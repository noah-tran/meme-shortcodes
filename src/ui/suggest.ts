import {
	App,
	Editor,
	EditorPosition,
	EditorSuggest,
	EditorSuggestContext,
	EditorSuggestTriggerInfo,
	TFile,
} from "obsidian";
import { isInsideMarkdownTableLine } from "../core/format";
import { isExcludedMarkdownContext, parseTriggerContext } from "../core/trigger";
import { MemeEntry, PluginSettings, SearchMatch } from "../types";
import { LibraryIndex } from "../vault/library-index";

export class MemeEditorSuggest extends EditorSuggest<SearchMatch> {
	private index: LibraryIndex;
	private getSettings: () => PluginSettings;
	private formatForEditor: (
		entry: MemeEntry,
		sourcePath: string,
		escapePipe: boolean,
		sizeOverride?: number
	) => string;
	private isAutoReplacing = false;
	private activeSizeOverride: number | undefined;

	constructor(
		app: App,
		index: LibraryIndex,
		getSettings: () => PluginSettings,
		formatForEditor: (
			entry: MemeEntry,
			sourcePath: string,
			escapePipe: boolean,
			sizeOverride?: number
		) => string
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

		const match = parseTriggerContext(lineBefore, settings.trigger, false);
		if (!match) {
			this.activeSizeOverride = undefined;
			return null;
		}

		// Only scan document lines for frontmatter/code fences when a trigger matched.
		const linesToCursor: string[] = [];
		for (let i = 0; i <= cursor.line; i++) {
			linesToCursor.push(editor.getLine(i));
		}

		if (isExcludedMarkdownContext(linesToCursor, cursor.line, cursor.ch)) {
			this.activeSizeOverride = undefined;
			return null;
		}

		if (match.kind === "exact-close") {
			this.activeSizeOverride = undefined;
			const exact = this.index.findExact(match.query);
			if (exact) {
				const start: EditorPosition = { line: cursor.line, ch: match.startCh };
				const end: EditorPosition = { line: cursor.line, ch: match.endCh };
				const sourcePath = file?.path ?? "";
				const escapePipe = isInsideMarkdownTableLine(lineText);
				const expectedText = lineText.slice(match.startCh, match.endCh);
				const replacement = this.formatForEditor(
					exact,
					sourcePath,
					escapePipe,
					match.sizeOverride
				);

				this.isAutoReplacing = true;
				queueMicrotask(() => {
					try {
						if (editor.getRange(start, end) === expectedText) {
							editor.replaceRange(replacement, start, end);
							void this.index.recordUsage(exact.relativePath);
						}
					} finally {
						this.isAutoReplacing = false;
					}
				});
			}
			return null;
		}

		this.activeSizeOverride = match.sizeOverride;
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

		if (this.activeSizeOverride !== undefined) {
			const sizeEl = el.createSpan({ cls: "meme-suggest-size" });
			sizeEl.setText(
				this.activeSizeOverride === 0 ? "original" : `${this.activeSizeOverride}px`
			);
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
		const escapePipe = isInsideMarkdownTableLine(editor.getLine(start.line));
		const formatted = this.formatForEditor(
			match.entry,
			sourcePath,
			escapePipe,
			this.activeSizeOverride
		);
		this.activeSizeOverride = undefined;
		editor.replaceRange(formatted, start, end);
		void this.index.recordUsage(match.entry.relativePath);
		this.close();
	}
}
