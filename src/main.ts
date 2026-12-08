import { Editor, MarkdownView, Notice, Plugin } from "obsidian";
import { formatMemeEmbed, isInsideMarkdownTableLine } from "./core/format";
import { pickRandomMeme } from "./core/random";
import { normalizeSettings } from "./settings";
import { MemeEntry, PluginSettings } from "./types";
import { AddMemeModal } from "./ui/add-modal";
import { CaptionMemeModal } from "./ui/caption-modal";
import { ExportPackModal } from "./ui/export-modal";
import { PickerModal } from "./ui/picker-modal";
import { QuickShortcodeModal } from "./ui/quick-shortcode-modal";
import { MemeSettingsTab } from "./ui/settings-tab";
import { MemeEditorSuggest } from "./ui/suggest";
import { FavoriteCommandManager } from "./vault/favorite-commands";
import { LibraryIndex } from "./vault/library-index";

export default class MemeShortcodesPlugin extends Plugin {
	settings: PluginSettings = normalizeSettings(null);
	private index!: LibraryIndex;
	private favoriteCommands!: FavoriteCommandManager;
	private trackedDocs = new Set<Document>();

	async onload(): Promise<void> {
		const rawSettings = (await this.loadData()) as Partial<PluginSettings> | null;
		this.settings = normalizeSettings(rawSettings);

		const saveSettings = async () => {
			await this.saveData(this.settings);
		};

		this.favoriteCommands = new FavoriteCommandManager(this, (entry, editor) => {
			this.insertIntoEditor(entry, editor, this.getActiveFilePath());
		});

		this.index = new LibraryIndex(
			this,
			this.settings,
			saveSettings,
			this.favoriteCommands
		);

		this.registerEditorSuggest(
			new MemeEditorSuggest(
				this.app,
				this.index,
				() => this.settings,
				(entry, sourcePath, escapePipe, sizeOverride) =>
					this.formatEntry(entry, sourcePath, escapePipe, sizeOverride)
			)
		);

		this.addRibbonIcon("smile", "Insert meme", () => {
			this.openPicker();
		});

		this.addCommand({
			id: "insert-meme",
			name: "Insert meme",
			callback: () => {
				this.openPicker();
			},
		});

		this.addCommand({
			id: "insert-last-used",
			name: "Insert last used meme",
			editorCallback: (editor: Editor) => {
				const last = this.index.getLastUsedEntry();
				if (!last) {
					new Notice("No recently used meme yet.");
					return;
				}
				this.insertIntoEditor(last, editor, this.getActiveFilePath());
			},
		});

		this.addCommand({
			id: "insert-by-shortcode",
			name: "Insert meme by shortcode",
			callback: () => {
				new QuickShortcodeModal(this.app, this.index, (entry) => {
					this.insertIntoActiveEditor(entry);
				}).open();
			},
		});

		this.addCommand({
			id: "add-from-clipboard",
			name: "Add meme from clipboard",
			callback: () => {
				new AddMemeModal(this.app, this.index, () => this.settings, {
					initialTab: "paste",
				}).open();
			},
		});

		this.addCommand({
			id: "insert-random",
			name: "Insert random meme",
			editorCallback: (editor: Editor) => {
				const chosen = pickRandomMeme(this.index.getEntries());
				if (!chosen) {
					new Notice("No memes in your library yet.");
					return;
				}
				this.insertIntoEditor(chosen, editor, this.getActiveFilePath());
			},
		});

		this.addCommand({
			id: "create-captioned-meme",
			name: "Create captioned meme",
			callback: () => {
				new CaptionMemeModal(this.app, this.index, () => this.settings).open();
			},
		});

		this.addCommand({
			id: "export-pack",
			name: "Export meme pack",
			callback: () => {
				new ExportPackModal(this.app, this.index).open();
			},
		});

		this.addSettingTab(
			new MemeSettingsTab(
				this.app,
				this,
				this.settings,
				this.index,
				saveSettings,
				() => this.syncInlineDisplayClass()
			)
		);

		this.registerEvent(
			this.app.workspace.on("window-open", (_win, winObj) => {
				this.trackedDocs.add(winObj.document);
				winObj.document.body?.toggleClass(
					"meme-shortcodes-inline",
					this.settings.inlineDisplay
				);
			})
		);

		this.registerEvent(
			this.app.workspace.on("window-close", (_win, winObj) => {
				winObj.document.body?.removeClass("meme-shortcodes-inline");
				this.trackedDocs.delete(winObj.document);
			})
		);

		this.app.workspace.onLayoutReady(() => {
			this.syncInlineDisplayClass();
			void this.index.initialize();
		});
	}

	onunload(): void {
		for (const doc of this.trackedDocs) {
			doc.body?.removeClass("meme-shortcodes-inline");
		}
		this.trackedDocs.clear();
		void this.index?.flush();
		this.favoriteCommands?.dispose();
	}

	private syncInlineDisplayClass(): void {
		const mainDoc = this.app.workspace.containerEl.doc;
		this.trackedDocs.add(mainDoc);
		for (const doc of this.trackedDocs) {
			doc.body?.toggleClass("meme-shortcodes-inline", this.settings.inlineDisplay);
		}
	}

	private openPicker(): void {
		new PickerModal(
			this.app,
			this.index,
			() => this.settings,
			(entry, sizeOverride) => this.insertIntoActiveEditor(entry, sizeOverride)
		).open();
	}

	private getActiveEditor(): Editor | null {
		const activeEditor = this.app.workspace.activeEditor?.editor;
		if (activeEditor) {
			return activeEditor;
		}
		const view = this.app.workspace.getActiveViewOfType(MarkdownView);
		return view?.editor ?? null;
	}

	private getActiveFilePath(): string {
		return this.app.workspace.getActiveFile()?.path ?? "";
	}

	private formatEntry(
		entry: MemeEntry,
		sourcePath: string,
		escapePipe = false,
		sizeOverride?: number
	): string {
		const tfile = this.index.getTFile(entry);
		const linkTarget = tfile
			? this.app.metadataCache.fileToLinktext(tfile, sourcePath)
			: entry.relativePath;

		return formatMemeEmbed({
			format: this.settings.insertFormat,
			linkTarget,
			vaultPath: entry.path,
			shortcode: entry.shortcode,
			size: sizeOverride ?? this.settings.defaultSize,
			escapePipe,
		});
	}

	private insertIntoEditor(
		entry: MemeEntry,
		editor: Editor,
		sourcePath: string,
		sizeOverride?: number
	): void {
		const lineText = editor.getLine(editor.getCursor("from").line);
		const escapePipe = isInsideMarkdownTableLine(lineText);
		const formatted = this.formatEntry(entry, sourcePath, escapePipe, sizeOverride);
		editor.replaceSelection(formatted);
		void this.index.recordUsage(entry.relativePath);
	}

	private insertIntoActiveEditor(entry: MemeEntry, sizeOverride?: number): void {
		const editor = this.getActiveEditor();
		if (!editor) {
			new Notice("Open a Markdown note to insert a meme.");
			return;
		}
		this.insertIntoEditor(entry, editor, this.getActiveFilePath(), sizeOverride);
	}

}
