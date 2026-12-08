import { App, Modal, Notice, Setting } from "obsidian";
import { normalizeAlias, normalizeTag, slugifyShortcode } from "../core/slugify";
import { normalizeSettings } from "../settings";
import { MemeEntry, PluginSettings } from "../types";
import { renameMemeInVault, trashMemeInVault } from "../vault/file-ops";
import { LibraryIndex } from "../vault/library-index";
import { CaptionMemeModal } from "./caption-modal";
import { ConfirmDeleteModal } from "./confirm-modal";

export class ManageMemeModal extends Modal {
	private index: LibraryIndex;
	private entry: MemeEntry;
	private onUpdated?: () => void;
	private getSettings?: () => PluginSettings;

	constructor(
		app: App,
		index: LibraryIndex,
		entry: MemeEntry,
		onUpdated?: () => void,
		getSettings?: () => PluginSettings
	) {
		super(app);
		this.index = index;
		this.entry = entry;
		this.onUpdated = onUpdated;
		this.getSettings = getSettings;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass("meme-manage-modal");

		contentEl.createEl("h2", { text: "Manage meme" });

		const previewWrap = contentEl.createDiv({ cls: "meme-manage-preview" });
		const thumbUrl = this.index.getThumbnailUrl(this.entry);
		if (thumbUrl) {
			previewWrap.createEl("img", {
				cls: "meme-manage-img",
				attr: { src: thumbUrl, alt: this.entry.shortcode },
			});
		}

		const infoEl = previewWrap.createDiv({ cls: "meme-manage-info" });
		infoEl.createDiv({ text: `:${this.entry.shortcode}:`, cls: "meme-manage-shortcode" });
		infoEl.createDiv({ text: this.entry.path, cls: "meme-manage-path" });

		let shortcodeValue = this.entry.baseSlug;
		let aliasesValue = this.entry.aliases.join(", ");
		let tagsValue = this.entry.tags.join(", ");
		let favoriteValue = this.entry.favorite;

		new Setting(contentEl)
			.setName("Shortcode")
			.setDesc("Renaming the shortcode renames the underlying image file.")
			.addText((text) => {
				text.setValue(shortcodeValue).onChange((val) => {
					shortcodeValue = val;
				});
			});

		new Setting(contentEl)
			.setName("Aliases")
			.setDesc("Comma-separated alternative shortcodes.")
			.addText((text) => {
				text
					.setPlaceholder("shiba, wow")
					.setValue(aliasesValue)
					.onChange((val) => {
						aliasesValue = val;
					});
			});

		new Setting(contentEl)
			.setName("Tags")
			.setDesc("Comma-separated tags for search filtering.")
			.addText((text) => {
				text
					.setPlaceholder("reaction, classic")
					.setValue(tagsValue)
					.onChange((val) => {
						tagsValue = val;
					});
			});

		new Setting(contentEl)
			.setName("Favorite")
			.setDesc("Pin to Favorites and register an Insert favorite command for hotkeys.")
			.addToggle((toggle) => {
				toggle.setValue(favoriteValue).onChange((val) => {
					favoriteValue = val;
				});
			});

		const actions = contentEl.createDiv({ cls: "meme-modal-actions meme-manage-actions" });

		const captionBtn = actions.createEl("button", { text: "Create captioned copy" });
		captionBtn.addEventListener("click", () => {
			const fallbackSettings = () =>
				normalizeSettings({ libraryFolder: this.index.getState().getLibraryFolder() });
			const settingsGetter = this.getSettings ?? fallbackSettings;
			const targetEntry = this.entry;
			this.close();
			new CaptionMemeModal(this.app, this.index, settingsGetter, {
				initialEntry: targetEntry,
				onCreated: this.onUpdated,
			}).open();
		});

		const deleteBtn = actions.createEl("button", {
			text: "Delete meme",
			cls: "mod-warning",
		});
		deleteBtn.addEventListener("click", () => {
			const file = this.index.getTFile(this.entry);
			if (!file) {
				new Notice("Meme file not found.");
				return;
			}
			new ConfirmDeleteModal(this.app, this.entry.filename, async () => {
				await trashMemeInVault(this.app, file);
				new Notice(`Moved "${this.entry.filename}" to trash.`);
				this.onUpdated?.();
				this.close();
			}).open();
		});

		const spacer = actions.createDiv({ cls: "meme-spacer" });
		spacer.setText("");

		const cancelBtn = actions.createEl("button", { text: "Cancel" });
		cancelBtn.addEventListener("click", () => this.close());

		const saveBtn = actions.createEl("button", {
			text: "Save changes",
			cls: "mod-cta",
		});
		saveBtn.addEventListener("click", () => {
			void this.handleSave(shortcodeValue, aliasesValue, tagsValue, favoriteValue);
		});
	}

	private async handleSave(
		rawShortcode: string,
		rawAliases: string,
		rawTags: string,
		favorite: boolean
	): Promise<void> {
		const file = this.index.getTFile(this.entry);
		if (!file) {
			new Notice("Meme file not found.");
			return;
		}

		const nextSlug = slugifyShortcode(rawShortcode);
		let targetRelPath = this.entry.relativePath;

		if (nextSlug !== this.entry.baseSlug) {
			try {
				const newPath = await renameMemeInVault(this.app, file, nextSlug);
				const rel = this.index.getState().toRelativePath(newPath);
				if (rel) {
					targetRelPath = rel;
				}
			} catch (err) {
				new Notice(err instanceof Error ? err.message : "Failed to rename meme.");
				return;
			}
		}

		const aliases = Array.from(
			new Set(
				rawAliases
					.split(",")
					.map((s) => normalizeAlias(s))
					.filter((a): a is string => a !== null)
			)
		);

		const tags = Array.from(
			new Set(
				rawTags
					.split(",")
					.map((s) => normalizeTag(s))
					.filter((t): t is string => t !== null)
			)
		);

		const existingMeta = this.index.getState().getMetadata().items[targetRelPath];
		this.index.updateEntryMeta(targetRelPath, {
			aliases,
			tags,
			favorite,
			source: existingMeta?.source,
		});

		new Notice("Meme updated.");
		this.onUpdated?.();
		this.close();
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
