import { App, Modal, Notice, Platform } from "obsidian";
import { pickRandomMeme } from "../core/random";
import { MemeEntry, PluginSettings } from "../types";
import { LibraryIndex } from "../vault/library-index";
import { AddMemeModal } from "./add-modal";
import { ManageMemeModal } from "./manage-modal";

type PickerTab = "all" | "recent" | "most-used" | "favorites";
type PickerFilter = { kind: "all" } | { kind: "folder"; value: string } | { kind: "tag"; value: string };

const RENDER_BATCH_SIZE = 60;

export class PickerModal extends Modal {
	private index: LibraryIndex;
	private getSettings: () => PluginSettings;
	private onInsert: (entry: MemeEntry, sizeOverride?: number) => void;

	private activeTab: PickerTab = "all";
	private activeFilter: PickerFilter = { kind: "all" };
	private selectedSize: number | undefined = undefined;
	private query = "";
	private filteredItems: MemeEntry[] = [];
	private renderedCount = 0;
	private observer: IntersectionObserver | null = null;

	private gridEl: HTMLElement | null = null;
	private tabsEl: HTMLElement | null = null;
	private filterBarEl: HTMLElement | null = null;
	private unsubscribeIndex: (() => void) | null = null;

	constructor(
		app: App,
		index: LibraryIndex,
		getSettings: () => PluginSettings,
		onInsert: (entry: MemeEntry, sizeOverride?: number) => void
	) {
		super(app);
		this.index = index;
		this.getSettings = getSettings;
		this.onInsert = onInsert;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass("meme-picker-modal");

		const headerEl = contentEl.createDiv({ cls: "meme-picker-header" });
		const searchInput = headerEl.createEl("input", {
			cls: "meme-picker-search",
			attr: {
				type: "search",
				placeholder: "Search memes by shortcode, alias, or tag...",
				"aria-label": "Search memes",
			},
		});
		searchInput.addEventListener("input", () => {
			this.query = searchInput.value;
			this.refreshGrid();
		});

		const settings = this.getSettings();
		const sizeSelect = headerEl.createEl("select", {
			cls: "meme-picker-size dropdown",
			attr: { "aria-label": "Insert size" },
		});
		const defaultLabel =
			settings.defaultSize === 0 ? "Default (original)" : `Default (${settings.defaultSize}px)`;
		sizeSelect.createEl("option", { value: "default", text: defaultLabel });
		for (const preset of settings.sizePresets) {
			sizeSelect.createEl("option", { value: String(preset), text: `${preset}px` });
		}
		sizeSelect.createEl("option", { value: "0", text: "Original" });
		sizeSelect.addEventListener("change", () => {
			this.selectedSize = sizeSelect.value === "default" ? undefined : Number(sizeSelect.value);
		});

		const randomBtn = headerEl.createEl("button", {
			text: "Random",
			cls: "meme-picker-random-btn",
			attr: { "aria-label": "Insert random meme" },
		});
		randomBtn.addEventListener("click", () => {
			const chosen = pickRandomMeme(this.filteredItems);
			if (!chosen) {
				new Notice("No matching memes to pick from.");
				return;
			}
			this.onInsert(chosen, this.selectedSize);
			this.close();
		});

		const addBtn = headerEl.createEl("button", {
			text: "Add meme",
			cls: "mod-cta meme-picker-add-btn",
		});
		addBtn.addEventListener("click", () => {
			new AddMemeModal(this.app, this.index, this.getSettings, {
				onAdded: () => this.refreshAll(),
			}).open();
		});

		this.tabsEl = contentEl.createDiv({ cls: "meme-tabs" });
		this.filterBarEl = contentEl.createDiv({ cls: "meme-filter-bar" });
		this.gridEl = contentEl.createDiv({ cls: "meme-picker-grid" });

		this.unsubscribeIndex = this.index.onChange(() => this.refreshAll());
		this.refreshAll();

		if (!Platform.isMobile) {
			window.setTimeout(() => searchInput.focus(), 20);
		}
	}

	private refreshAll(): void {
		this.renderTabs();
		this.renderFilterBar();
		this.refreshGrid();
	}

	private renderFilterBar(): void {
		if (!this.filterBarEl) return;
		this.filterBarEl.empty();

		const folders = this.index.getFolders();
		const tags = this.index.getTags();
		if (folders.length === 0 && tags.length === 0) {
			this.filterBarEl.addClass("meme-hidden");
			return;
		}
		this.filterBarEl.removeClass("meme-hidden");

		const addChip = (label: string, filter: PickerFilter) => {
			const isActive =
				this.activeFilter.kind === filter.kind &&
				(filter.kind === "all" ||
					(this.activeFilter.kind !== "all" && this.activeFilter.value === filter.value));
			const chip = this.filterBarEl!.createEl("button", {
				text: label,
				cls: isActive ? "meme-filter-chip is-active" : "meme-filter-chip",
			});
			chip.addEventListener("click", () => {
				this.activeFilter = filter;
				this.renderFilterBar();
				this.refreshGrid();
			});
		};

		addChip("All packs", { kind: "all" });
		for (const folder of folders) {
			addChip(`${folder}/`, { kind: "folder", value: folder });
		}
		for (const tag of tags) {
			addChip(`#${tag}`, { kind: "tag", value: tag });
		}
	}

	private renderTabs(): void {
		if (!this.tabsEl) return;
		this.tabsEl.empty();

		const allCount = this.index.getEntries().length;
		const recentCount = this.index.getRecentEntries().length;
		const mostUsedCount = this.index.getMostUsedEntries().length;
		const favCount = this.index.getFavoriteEntries().length;

		const tabs: Array<{ id: PickerTab; label: string }> = [
			{ id: "all", label: `All (${allCount})` },
			{ id: "recent", label: `Recent (${recentCount})` },
			{ id: "most-used", label: `Most used (${mostUsedCount})` },
			{ id: "favorites", label: `Favorites (${favCount})` },
		];

		for (const tab of tabs) {
			const btn = this.tabsEl.createEl("button", {
				text: tab.label,
				cls: this.activeTab === tab.id ? "meme-tab is-active" : "meme-tab",
			});
			btn.addEventListener("click", () => {
				this.activeTab = tab.id;
				this.renderTabs();
				this.refreshGrid();
			});
		}
	}

	private getSourceEntries(): MemeEntry[] {
		if (this.activeTab === "recent") {
			return this.index.getRecentEntries();
		}
		if (this.activeTab === "most-used") {
			return this.index.getMostUsedEntries();
		}
		if (this.activeTab === "favorites") {
			return this.index.getFavoriteEntries();
		}
		return [...this.index.getEntries()];
	}

	private refreshGrid(): void {
		if (!this.gridEl) return;
		this.disconnectObserver();
		this.gridEl.empty();
		this.renderedCount = 0;

		const source = this.getSourceEntries();
		const q = this.query.trim().toLowerCase();

		let items: MemeEntry[];
		if (q.length === 0) {
			items = source;
		} else if (this.activeTab === "all") {
			items = this.index.search(q, 0).map((m) => m.entry);
		} else {
			items = source.filter((e) => e.searchTokens.includes(q));
		}

		if (this.activeFilter.kind === "folder") {
			const folder = this.activeFilter.value;
			items = items.filter((e) => e.folder === folder);
		} else if (this.activeFilter.kind === "tag") {
			const tag = this.activeFilter.value;
			items = items.filter((e) => e.tags.includes(tag));
		}
		this.filteredItems = items;

		if (this.filteredItems.length === 0) {
			this.renderEmptyState(this.gridEl);
			return;
		}

		this.renderNextBatch();
	}

	private renderEmptyState(container: HTMLElement): void {
		const emptyEl = container.createDiv({ cls: "meme-empty-state" });
		if (this.index.getEntries().length === 0) {
			emptyEl.createEl("p", {
				text: `No memes in your library yet (${this.getSettings().libraryFolder}/).`,
			});
			const cta = emptyEl.createEl("button", {
				text: "Add meme",
				cls: "mod-cta",
			});
			cta.addEventListener("click", () => {
				new AddMemeModal(this.app, this.index, this.getSettings, {
					onAdded: () => this.refreshAll(),
				}).open();
			});
		} else {
			emptyEl.createEl("p", { text: "No matching memes found." });
		}
	}

	private renderNextBatch(): void {
		if (!this.gridEl) return;

		const existingSentinel = this.gridEl.querySelector(".meme-grid-sentinel");
		if (existingSentinel) {
			existingSentinel.remove();
		}

		const nextEnd = Math.min(
			this.renderedCount + RENDER_BATCH_SIZE,
			this.filteredItems.length
		);

		for (let i = this.renderedCount; i < nextEnd; i++) {
			const entry = this.filteredItems[i];
			this.renderCard(this.gridEl, entry);
		}
		this.renderedCount = nextEnd;

		if (this.renderedCount < this.filteredItems.length) {
			const sentinel = this.gridEl.createDiv({ cls: "meme-grid-sentinel" });
			this.observer = new IntersectionObserver(
				(entries) => {
					if (entries.some((e) => e.isIntersecting)) {
						this.disconnectObserver();
						this.renderNextBatch();
					}
				},
				{ root: this.gridEl, rootMargin: "120px" }
			);
			this.observer.observe(sentinel);
		}
	}

	private renderCard(container: HTMLElement, entry: MemeEntry): void {
		const card = container.createDiv({
			cls: "meme-card",
			attr: { tabindex: "0", role: "button", "aria-label": `Insert ${entry.shortcode}` },
		});

		const thumbUrl = this.index.getThumbnailUrl(entry);
		const imgWrap = card.createDiv({ cls: "meme-card-thumb" });
		if (thumbUrl) {
			imgWrap.createEl("img", {
				cls: "meme-card-img",
				attr: {
					src: thumbUrl,
					alt: entry.shortcode,
					loading: "lazy",
					decoding: "async",
				},
			});
		}

		const label = card.createDiv({ cls: "meme-card-label" });
		label.setText(`:${entry.shortcode}:`);

		if (entry.favorite) {
			const star = card.createSpan({ text: "★", cls: "meme-card-fav" });
			star.setAttr("aria-label", "Favorite");
		}

		const manageBtn = card.createEl("button", {
			text: "⋯",
			cls: "meme-card-manage",
			attr: { "aria-label": `Manage ${entry.shortcode}`, title: "Manage meme" },
		});
		manageBtn.addEventListener("click", (evt) => {
			evt.stopPropagation();
			new ManageMemeModal(
				this.app,
				this.index,
				entry,
				() => this.refreshAll(),
				this.getSettings
			).open();
		});

		const triggerInsert = () => {
			this.onInsert(entry, this.selectedSize);
			this.close();
		};

		card.addEventListener("click", triggerInsert);
		card.addEventListener("keydown", (evt) => {
			if (evt.key === "Enter" || evt.key === " ") {
				evt.preventDefault();
				triggerInsert();
			}
		});
	}

	private disconnectObserver(): void {
		if (this.observer) {
			this.observer.disconnect();
			this.observer = null;
		}
	}

	onClose(): void {
		this.disconnectObserver();
		if (this.unsubscribeIndex) {
			this.unsubscribeIndex();
			this.unsubscribeIndex = null;
		}
		this.contentEl.empty();
	}
}
