import {
	LibraryMetadataFile,
	MemeEntry,
	MemeMetaRecord,
	SearchMatch,
	SupportedImageExt,
} from "../types";
import { resolveShortcodeConflicts } from "./conflicts";
import { findExactMeme, searchMemes } from "./search";
import { getBasename, getSupportedExtension, normalizeVaultPath } from "./slugify";

export interface FavoriteCommandDiff {
	toRemove: string[];
	toAdd: Array<{ relativePath: string; shortcode: string; commandId: string }>;
}

/**
 * Pure, framework-free in-memory index state for the meme library.
 * Handles deterministic conflict resolution, incremental vault events,
 * metadata lookups, and dynamic favorite command diffing.
 */
export class LibraryIndexState {
	private libraryFolder: string;
	private metadata: LibraryMetadataFile;
	private recentPaths: string[];
	private usageCounts: Record<string, number>;
	private trackedFiles = new Map<string, { relativePath: string; filename: string; ext: SupportedImageExt }>();
	private entries: MemeEntry[] = [];
	private entriesByPath = new Map<string, MemeEntry>();
	private entriesByRelativePath = new Map<string, MemeEntry>();

	constructor(
		libraryFolder: string,
		metadata: LibraryMetadataFile = { version: 1, items: {} },
		recentPaths: string[] = [],
		usageCounts: Record<string, number> = {}
	) {
		this.libraryFolder = normalizeVaultPath(libraryFolder) || "_memes";
		this.metadata = metadata;
		this.recentPaths = [...recentPaths];
		this.usageCounts = { ...usageCounts };
	}

	getLibraryFolder(): string {
		return this.libraryFolder;
	}

	setLibraryFolder(folder: string): void {
		this.libraryFolder = normalizeVaultPath(folder) || "_memes";
	}

	getMetadata(): LibraryMetadataFile {
		return this.metadata;
	}

	setMetadata(metadata: LibraryMetadataFile): void {
		this.metadata = metadata;
		this.recomputeEntries();
	}

	setRecentPaths(recentPaths: readonly string[]): void {
		this.recentPaths = [...recentPaths];
		this.recomputeEntries();
	}

	getUsageCounts(): Record<string, number> {
		return this.usageCounts;
	}

	setUsageCounts(usageCounts: Record<string, number>): void {
		this.usageCounts = { ...usageCounts };
		this.recomputeEntries();
	}

	isInsideLibrary(vaultPath: string): boolean {
		const norm = normalizeVaultPath(vaultPath);
		const prefix = `${this.libraryFolder}/`;
		return norm.startsWith(prefix);
	}

	toRelativePath(vaultPath: string): string | null {
		const norm = normalizeVaultPath(vaultPath);
		const prefix = `${this.libraryFolder}/`;
		if (!norm.startsWith(prefix)) {
			return null;
		}
		return norm.slice(prefix.length);
	}

	/** Full rebuild from a list of all vault file paths. */
	rebuild(
		vaultPaths: readonly string[],
		metadata?: LibraryMetadataFile,
		recentPaths?: readonly string[],
		usageCounts?: Record<string, number>
	): void {
		if (metadata) {
			this.metadata = metadata;
		}
		if (recentPaths) {
			this.recentPaths = [...recentPaths];
		}
		if (usageCounts) {
			this.usageCounts = { ...usageCounts };
		}

		this.trackedFiles.clear();
		for (const rawPath of vaultPaths) {
			this.addTrackedFile(rawPath);
		}
		this.recomputeEntries();
	}

	/** Incrementally handle a vault file creation. Returns true if index changed. */
	handleCreate(vaultPath: string): boolean {
		if (!this.addTrackedFile(vaultPath)) {
			return false;
		}
		this.recomputeEntries();
		return true;
	}

	/** Incrementally handle a vault file deletion. Returns true if index changed. */
	handleDelete(vaultPath: string): boolean {
		const norm = normalizeVaultPath(vaultPath);
		const existing = this.trackedFiles.get(norm);
		if (!existing) {
			return false;
		}
		this.trackedFiles.delete(norm);
		delete this.metadata.items[existing.relativePath];
		delete this.usageCounts[existing.relativePath];
		this.recomputeEntries();
		return true;
	}

	/**
	 * Incrementally handle a vault file rename or move (into, within, or out of libraryFolder).
	 * Returns true if the index changed.
	 */
	handleRename(oldVaultPath: string, newVaultPath: string): boolean {
		const oldNorm = normalizeVaultPath(oldVaultPath);
		const newNorm = normalizeVaultPath(newVaultPath);
		const oldTracked = this.trackedFiles.get(oldNorm);
		const newRel = this.toRelativePath(newNorm);
		const newExt = newRel ? getSupportedExtension(newNorm) : null;

		let changed = false;

		if (oldTracked) {
			this.trackedFiles.delete(oldNorm);
			changed = true;

			if (newRel && newExt) {
				// Moved or renamed within libraryFolder: migrate metadata & recents.
				const oldRecord = this.metadata.items[oldTracked.relativePath];
				if (oldRecord) {
					delete this.metadata.items[oldTracked.relativePath];
					this.metadata.items[newRel] = oldRecord;
				}
				const recentIdx = this.recentPaths.indexOf(oldTracked.relativePath);
				if (recentIdx !== -1) {
					this.recentPaths[recentIdx] = newRel;
				}
				const prevCount = this.usageCounts[oldTracked.relativePath];
				if (prevCount !== undefined) {
					delete this.usageCounts[oldTracked.relativePath];
					this.usageCounts[newRel] = prevCount;
				}
			} else {
				// Moved out of libraryFolder or renamed to unsupported ext.
				delete this.metadata.items[oldTracked.relativePath];
				delete this.usageCounts[oldTracked.relativePath];
			}
		}

		if (newRel && newExt) {
			this.trackedFiles.set(newNorm, {
				relativePath: newRel,
				filename: getBasename(newNorm),
				ext: newExt,
			});
			changed = true;
		}

		if (changed) {
			this.recomputeEntries();
		}
		return changed;
	}

	updateEntryMeta(relativePath: string, record: MemeMetaRecord): boolean {
		if (!this.entriesByRelativePath.has(relativePath)) {
			return false;
		}
		const hasData = record.aliases.length > 0 || record.tags.length > 0 || record.favorite || Boolean(record.source);
		if (hasData) {
			this.metadata.items[relativePath] = record;
		} else {
			delete this.metadata.items[relativePath];
		}
		this.recomputeEntries();
		return true;
	}

	getEntries(): readonly MemeEntry[] {
		return this.entries;
	}

	getByPath(vaultPath: string): MemeEntry | undefined {
		return this.entriesByPath.get(normalizeVaultPath(vaultPath));
	}

	getByRelativePath(relativePath: string): MemeEntry | undefined {
		return this.entriesByRelativePath.get(relativePath);
	}

	getRecentEntries(): MemeEntry[] {
		const result: MemeEntry[] = [];
		for (const rel of this.recentPaths) {
			const entry = this.entriesByRelativePath.get(rel);
			if (entry) {
				result.push(entry);
			}
		}
		return result;
	}

	getFavoriteEntries(): MemeEntry[] {
		return this.entries.filter((e) => e.favorite);
	}

	getMostUsedEntries(): MemeEntry[] {
		return this.entries
			.filter((e) => e.usageCount > 0)
			.sort((a, b) => {
				if (b.usageCount !== a.usageCount) {
					return b.usageCount - a.usageCount;
				}
				if (a.lastUsedRank !== b.lastUsedRank) {
					if (a.lastUsedRank === -1) return 1;
					if (b.lastUsedRank === -1) return -1;
					return a.lastUsedRank - b.lastUsedRank;
				}
				return a.shortcode.localeCompare(b.shortcode);
			});
	}

	search(query: string, limit = 10): SearchMatch[] {
		return searchMemes(this.entries, query, limit);
	}

	getTags(): string[] {
		const tags = new Set<string>();
		for (const entry of this.entries) {
			for (const tag of entry.tags) {
				tags.add(tag);
			}
		}
		return Array.from(tags).sort((a, b) => a.localeCompare(b));
	}

	getFolders(): string[] {
		const folders = new Set<string>();
		for (const entry of this.entries) {
			if (entry.folder) {
				folders.add(entry.folder);
			}
		}
		return Array.from(folders).sort((a, b) => a.localeCompare(b));
	}

	findExact(query: string): MemeEntry | null {
		return findExactMeme(this.entries, query);
	}

	/**
	 * Compute which dynamic favorite commands need to be removed or added
	 * compared to the currently registered command map (`relativePath -> commandId`).
	 */
	diffFavoriteCommands(registered: ReadonlyMap<string, string>): FavoriteCommandDiff {
		const desired = new Map<string, { shortcode: string; commandId: string }>();
		for (const entry of this.entries) {
			if (entry.favorite) {
				desired.set(entry.relativePath, {
					shortcode: entry.shortcode,
					commandId: `insert-favorite-${entry.shortcode}`,
				});
			}
		}

		const toRemove: string[] = [];
		const toAdd: Array<{ relativePath: string; shortcode: string; commandId: string }> = [];

		for (const [relPath, existingCmdId] of registered.entries()) {
			const want = desired.get(relPath);
			if (!want || want.commandId !== existingCmdId) {
				toRemove.push(relPath);
			}
		}

		for (const [relPath, want] of desired.entries()) {
			const existingCmdId = registered.get(relPath);
			if (!existingCmdId || existingCmdId !== want.commandId) {
				toAdd.push({
					relativePath: relPath,
					shortcode: want.shortcode,
					commandId: want.commandId,
				});
			}
		}

		return { toRemove, toAdd };
	}

	private addTrackedFile(vaultPath: string): boolean {
		const norm = normalizeVaultPath(vaultPath);
		const rel = this.toRelativePath(norm);
		if (!rel) {
			return false;
		}
		const ext = getSupportedExtension(norm);
		if (!ext) {
			return false;
		}
		this.trackedFiles.set(norm, {
			relativePath: rel,
			filename: getBasename(norm),
			ext,
		});
		return true;
	}

	private recomputeEntries(): void {
		const recentRankMap = new Map<string, number>();
		this.recentPaths.forEach((rel, idx) => {
			if (!recentRankMap.has(rel)) {
				recentRankMap.set(rel, idx);
			}
		});

		const rawItems = Array.from(this.trackedFiles.entries()).map(([path, info]) => ({
			path,
			relativePath: info.relativePath,
			filename: info.filename,
			ext: info.ext,
		}));

		const resolved = resolveShortcodeConflicts(rawItems);
		this.entries = [];
		this.entriesByPath.clear();
		this.entriesByRelativePath.clear();

		for (const res of resolved) {
			const meta = this.metadata.items[res.item.relativePath];
			const aliases = meta?.aliases ?? [];
			const tags = meta?.tags ?? [];
			const favorite = meta?.favorite ?? false;
			const lastUsedRank = recentRankMap.get(res.item.relativePath) ?? -1;
			const usageCount = this.usageCounts[res.item.relativePath] ?? 0;
			const slashIdx = res.item.relativePath.lastIndexOf("/");
			const folder = slashIdx > 0 ? res.item.relativePath.slice(0, slashIdx) : "";

			const entry: MemeEntry = {
				path: res.item.path,
				relativePath: res.item.relativePath,
				folder,
				filename: res.item.filename,
				ext: res.item.ext,
				baseSlug: res.baseSlug,
				shortcode: res.shortcode,
				hasConflict: res.hasConflict,
				aliases,
				tags,
				favorite,
				lastUsedRank,
				usageCount,
				searchTokens: [res.shortcode, ...aliases, ...tags].join(" ").toLowerCase(),
			};

			this.entries.push(entry);
			this.entriesByPath.set(entry.path, entry);
			this.entriesByRelativePath.set(entry.relativePath, entry);
		}
	}
}
