import { App, Plugin, TAbstractFile, TFile, Vault } from "obsidian";
import { LibraryIndexState } from "../core/index-state";
import { MemeEntry, MemeMetaRecord, PluginSettings, SearchMatch } from "../types";
import { FavoriteCommandManager } from "./favorite-commands";
import { MetadataStore } from "./metadata-store";

export class LibraryIndex {
	private app: App;
	private plugin: Plugin;
	private settings: PluginSettings;
	private saveSettings: () => Promise<void>;
	private state: LibraryIndexState;
	private metaStore: MetadataStore;
	private favoriteCommands: FavoriteCommandManager;
	private listeners = new Set<() => void>();

	constructor(
		plugin: Plugin,
		settings: PluginSettings,
		saveSettings: () => Promise<void>,
		favoriteCommands: FavoriteCommandManager
	) {
		this.plugin = plugin;
		this.app = plugin.app;
		this.settings = settings;
		this.saveSettings = saveSettings;
		this.state = new LibraryIndexState(
			settings.libraryFolder,
			undefined,
			settings.recentPaths,
			settings.usageCounts
		);
		this.metaStore = new MetadataStore(this.app, settings.libraryFolder);
		this.favoriteCommands = favoriteCommands;
	}

	getState(): LibraryIndexState {
		return this.state;
	}

	onChange(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	}

	private emitChange(): void {
		this.favoriteCommands.reconcile(this.state);
		for (const listener of this.listeners) {
			listener();
		}
	}

	async initialize(): Promise<void> {
		await this.rebuildFromVault();

		this.plugin.registerEvent(
			this.app.vault.on("create", (file: TAbstractFile) => {
				if (file instanceof TFile && this.state.handleCreate(file.path)) {
					this.emitChange();
				}
			})
		);

		this.plugin.registerEvent(
			this.app.vault.on("delete", (file: TAbstractFile) => {
				if (file instanceof TFile && this.state.handleDelete(file.path)) {
					this.settings.usageCounts = { ...this.state.getUsageCounts() };
					void this.saveSettings();
					this.metaStore.scheduleSave(this.state.getMetadata());
					this.emitChange();
				}
			})
		);

		this.plugin.registerEvent(
			this.app.vault.on("rename", (file: TAbstractFile, oldPath: string) => {
				if (file instanceof TFile && this.state.handleRename(oldPath, file.path)) {
					this.settings.usageCounts = { ...this.state.getUsageCounts() };
					void this.saveSettings();
					this.metaStore.scheduleSave(this.state.getMetadata());
					this.emitChange();
				}
			})
		);

		this.plugin.registerEvent(
			this.app.vault.on("modify", (file: TAbstractFile) => {
				if (
					file instanceof TFile &&
					file.path === this.metaStore.getMetaPath() &&
					!this.metaStore.isSelfWriteWindow()
				) {
					void this.reloadMetadata();
				}
			})
		);
	}

	async rebuildFromVault(): Promise<void> {
		this.state.setLibraryFolder(this.settings.libraryFolder);
		this.metaStore.setLibraryFolder(this.settings.libraryFolder);
		const metadata = await this.metaStore.load();
		const folder = this.app.vault.getFolderByPath(this.settings.libraryFolder);
		const paths: string[] = [];
		if (folder) {
			Vault.recurseChildren(folder, (child: TAbstractFile) => {
				if (child instanceof TFile) {
					paths.push(child.path);
				}
			});
		}
		this.state.rebuild(
			paths,
			metadata,
			this.settings.recentPaths,
			this.settings.usageCounts
		);
		this.emitChange();
	}

	async reloadMetadata(): Promise<void> {
		const metadata = await this.metaStore.load();
		this.state.setMetadata(metadata);
		this.emitChange();
	}

	getEntries(): readonly MemeEntry[] {
		return this.state.getEntries();
	}

	getRecentEntries(): MemeEntry[] {
		return this.state.getRecentEntries();
	}

	getFavoriteEntries(): MemeEntry[] {
		return this.state.getFavoriteEntries();
	}

	getMostUsedEntries(): MemeEntry[] {
		return this.state.getMostUsedEntries();
	}

	getFolders(): string[] {
		return this.state.getFolders();
	}

	getTags(): string[] {
		return this.state.getTags();
	}

	getLastUsedEntry(): MemeEntry | null {
		const recents = this.state.getRecentEntries();
		return recents.length > 0 ? recents[0] : null;
	}

	search(query: string, limit = 10): SearchMatch[] {
		return this.state.search(query, limit);
	}

	findExact(query: string): MemeEntry | null {
		return this.state.findExact(query);
	}

	getTFile(entry: MemeEntry): TFile | null {
		const file = this.app.vault.getAbstractFileByPath(entry.path);
		return file instanceof TFile ? file : null;
	}

	getThumbnailUrl(entry: MemeEntry): string | null {
		const file = this.getTFile(entry);
		return file ? this.app.vault.getResourcePath(file) : null;
	}

	async recordUsage(relativePath: string): Promise<void> {
		const next = [
			relativePath,
			...this.settings.recentPaths.filter((p) => p !== relativePath),
		].slice(0, this.settings.recentLimit);
		this.settings.recentPaths = next;
		this.settings.usageCounts[relativePath] = (this.settings.usageCounts[relativePath] ?? 0) + 1;
		this.state.setRecentPaths(next);
		this.state.setUsageCounts(this.settings.usageCounts);
		await this.saveSettings();
		this.emitChange();
	}

	updateEntryMeta(relativePath: string, record: MemeMetaRecord): void {
		if (this.state.updateEntryMeta(relativePath, record)) {
			this.metaStore.scheduleSave(this.state.getMetadata());
			this.emitChange();
		}
	}

	async flush(): Promise<void> {
		await this.metaStore.flush();
	}
}
