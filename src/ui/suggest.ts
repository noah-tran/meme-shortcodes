import {
	App,
	Editor,
	EditorPosition,
	EditorSuggest,
	EditorSuggestContext,
	EditorSuggestTriggerInfo,
	TFile,
} from "obsidian";
import { isExcludedMarkdownContext, parseTriggerContext } from "../core/trigger";
import { MemeEntry, PluginSettings, SearchMatch } from "../types";
import { LibraryIndex } from "../vault/library-index";

export class MemeEditorSuggest extends EditorSuggest<SearchMatch> {
	private index: LibraryIndex;
	private getSettings: () => PluginSettings;
	private formatForEditor: (entry: MemeEntry, sourcePath: string) => string;
	private isAutoReplacing = false;

	constructor(
		app: App,
		index: LibraryIndex,
		getSettings: () => PluginSettings,
		formatForEditor: (entry: MemeEntry, sourcePath: string) => string
	) {
		super(app);
		this.index = index;
		this.getSettings = getSettings;
		this.formatForEditor = formatForEditor;
	}

	onTrigger(
		cursor: EditorPosition,
		editor: Editor,
		file: TFile | null
	): EditorSuggestTriggerInfo | null {
		if (this.isAutoReplacing) {
			return null;
		}

		const settings = this.getSettings();
		const lineText = editor.getLine(cursor.line);
		const lineBefore = lineText.slice(0, cursor.ch);

		// Collect lines up to cursor to check YAML frontmatter and code fences.
		const linesToCursor: string[] = [];
		for (let i = 0; i <= cursor.line; i++) {
			linesToCursor.push(editor.getLine(i));
		}

		const excluded = isExcludedMarkdownContext(linesToCursor, cursor.line, cursor.ch);
		const match = parseTriggerContext(lineBefore, settings.trigger, excluded);
		if (!match) {
			return null;
		}

		if (match.kind === "exact-close") {
			const exact = this.index.findExact(match.query);
			if (exact) {
				const start: EditorPosition = { line: cursor.line, ch: match.startCh };
				const end: EditorPosition = { line: cursor.line, ch: match.endCh };
				const sourcePath = file?.path ?? "";
				const replacement = this.formatForEditor(exact, sourcePath);

				this.isAutoReplacing = true;
				queueMicrotask(() => {
					try {
						editor.replaceRange(replacement, start, end);
						void this.index.recordUsage(exact.relativePath);
					} finally {
						this.isAutoReplacing = false;
					}
				});
			}
			return null;
		}

		return {
			start: { line: cursor.line, ch: match.startCh },
			end: { line: cursor.line, ch: match.endCh },
			query: match.query,
		};
	}

	getSuggestions(context: EditorSuggestContext): SearchMatch[] {
		return this.index.search(context.query, 10);
	}

	renderSuggestion(match: SearchMatch, el: HTMLElement): void {
		el.addClass("meme-suggest-item");

		const thumbUrl = this.index.getThumbnailUrl(match.entry);
		const thumbWrap = el.createDiv({ cls: "meme-suggest-thumb" });
		if (thumbUrl) {
			const img = thumbWrap.createEl("img", {
				attr: {
					src: thumbUrl,
					alt: match.entry.shortcode,
					loading: "lazy",
					decoding: "async",
				},
			});
			img.addClass("meme-suggest-img");
		}

		const textWrap = el.createDiv({ cls: "meme-suggest-text" });
		const titleEl = textWrap.createSpan({ cls: "meme-suggest-shortcode" });
		titleEl.setText(`:${match.entry.shortcode}:`);

		if (match.matchedAlias) {
			const aliasEl = textWrap.createSpan({ cls: "meme-suggest-alias" });
			aliasEl.setText(`alias: ${match.matchedAlias}`);
		}

		if (match.entry.favorite) {
			const favEl = el.createSpan({ cls: "meme-suggest-fav" });
			favEl.setText("★");
			favEl.setAttr("aria-label", "Favorite");
		}
	}

	selectSuggestion(match: SearchMatch, _evt: MouseEvent | KeyboardEvent): void {
		if (!this.context) {
			return;
		}
		const { editor, start, end, file } = this.context;
		const sourcePath = file?.path ?? "";
		const formatted = this.formatForEditor(match.entry, sourcePath);
		editor.replaceRange(formatted, start, end);
		void this.index.recordUsage(match.entry.relativePath);
		this.close();
	}
}
