import { App, FuzzyMatch, FuzzySuggestModal } from "obsidian";
import { MemeEntry } from "../types";
import { LibraryIndex } from "../vault/library-index";

export class QuickShortcodeModal extends FuzzySuggestModal<MemeEntry> {
	private index: LibraryIndex;
	private onChoose: (entry: MemeEntry) => void;

	constructor(
		app: App,
		index: LibraryIndex,
		onChoose: (entry: MemeEntry) => void
	) {
		super(app);
		this.index = index;
		this.onChoose = onChoose;
		this.setPlaceholder("Type a meme shortcode or alias...");
	}

	getItems(): MemeEntry[] {
		return [...this.index.getEntries()];
	}

	getItemText(item: MemeEntry): string {
		return item.aliases.length > 0
			? `${item.shortcode} ${item.aliases.join(" ")}`
			: item.shortcode;
	}

	renderSuggestion(match: FuzzyMatch<MemeEntry>, el: HTMLElement): void {
		const entry = match.item;
		el.addClass("meme-suggest-item");

		const thumbUrl = this.index.getThumbnailUrl(entry);
		const thumbWrap = el.createDiv({ cls: "meme-suggest-thumb" });
		if (thumbUrl) {
			thumbWrap.createEl("img", {
				cls: "meme-suggest-img",
				attr: {
					src: thumbUrl,
					alt: entry.shortcode,
					loading: "lazy",
					decoding: "async",
				},
			});
		}

		const textWrap = el.createDiv({ cls: "meme-suggest-text" });
		textWrap.createSpan({
			text: `:${entry.shortcode}:`,
			cls: "meme-suggest-shortcode",
		});

		if (entry.aliases.length > 0) {
			textWrap.createSpan({
				text: entry.aliases.join(", "),
				cls: "meme-suggest-alias",
			});
		}

		if (entry.favorite) {
			const fav = el.createSpan({ text: "★", cls: "meme-suggest-fav" });
			fav.setAttr("aria-label", "Favorite");
		}
	}

	onChooseItem(item: MemeEntry, _evt: MouseEvent | KeyboardEvent): void {
		this.onChoose(item);
	}
}
