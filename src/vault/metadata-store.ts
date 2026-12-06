import { App, normalizePath, TFile } from "obsidian";
import { LibraryMetadataFile } from "../types";
import { ensureFolderExists } from "./file-ops";

const META_FILENAME = "_meta.json";
const SAVE_DEBOUNCE_MS = 200;
const SELF_WRITE_IGNORE_MS = 1500;

function emptyMetadata(): LibraryMetadataFile {
	return { version: 1, items: {} };
}

function parseMetadataJson(raw: string): LibraryMetadataFile {
	try {
		const parsed = JSON.parse(raw) as Partial<LibraryMetadataFile>;
		if (!parsed || typeof parsed !== "object" || !parsed.items || typeof parsed.items !== "object") {
			return emptyMetadata();
		}
		const items: LibraryMetadataFile["items"] = {};
		for (const [key, val] of Object.entries(parsed.items)) {
			if (!val || typeof val !== "object") continue;
			items[key] = {
				aliases: Array.isArray(val.aliases)
					? val.aliases.filter((a): a is string => typeof a === "string")
					: [],
				tags: Array.isArray(val.tags)
					? val.tags.filter((t): t is string => typeof t === "string")
					: [],
				favorite: Boolean(val.favorite),
				source: val.source,
			};
		}
		return { version: 1, items };
	} catch {
		return emptyMetadata();
	}
}

export class MetadataStore {
	private app: App;
	private libraryFolder: string;
	private saveTimer: number | null = null;
	private pendingData: LibraryMetadataFile | null = null;
	private lastSelfWriteAt = 0;

	constructor(app: App, libraryFolder: string) {
		this.app = app;
		this.libraryFolder = libraryFolder;
	}

	setLibraryFolder(folder: string): void {
		this.libraryFolder = folder;
	}

	getMetaPath(): string {
		return normalizePath(`${this.libraryFolder}/${META_FILENAME}`);
	}

	isSelfWriteWindow(): boolean {
		return Date.now() - this.lastSelfWriteAt < SELF_WRITE_IGNORE_MS;
	}

	async load(): Promise<LibraryMetadataFile> {
		const metaPath = this.getMetaPath();
		const abstract = this.app.vault.getAbstractFileByPath(metaPath);
		if (!(abstract instanceof TFile)) {
			return emptyMetadata();
		}
		try {
			const raw = await this.app.vault.read(abstract);
			return parseMetadataJson(raw);
		} catch (err) {
			console.error("Meme Shortcodes: failed to read _meta.json", err);
			return emptyMetadata();
		}
	}

	scheduleSave(data: LibraryMetadataFile): void {
		this.pendingData = data;
		if (this.saveTimer !== null) {
			window.clearTimeout(this.saveTimer);
		}
		this.saveTimer = window.setTimeout(() => {
			this.saveTimer = null;
			void this.flush();
		}, SAVE_DEBOUNCE_MS);
	}

	async flush(): Promise<void> {
		if (this.saveTimer !== null) {
			window.clearTimeout(this.saveTimer);
			this.saveTimer = null;
		}
		if (!this.pendingData) {
			return;
		}
		const data = this.pendingData;
		this.pendingData = null;

		const metaPath = this.getMetaPath();
		const serialized = JSON.stringify(data, null, 2);

		try {
			const existing = this.app.vault.getAbstractFileByPath(metaPath);
			this.lastSelfWriteAt = Date.now();
			if (existing instanceof TFile) {
				await this.app.vault.modify(existing, serialized);
			} else {
				await ensureFolderExists(this.app, this.libraryFolder);
				await this.app.vault.create(metaPath, serialized);
			}
		} catch (err) {
			console.error("Meme Shortcodes: failed to save _meta.json", err);
		}
	}
}
