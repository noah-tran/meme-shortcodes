export const SUPPORTED_EXTENSIONS = ["png", "jpg", "jpeg", "gif", "webp"] as const;

export type SupportedImageExt = (typeof SUPPORTED_EXTENSIONS)[number];

export type InsertFormat = "wikilink" | "markdown";

export interface PluginSettings {
	libraryFolder: string;
	trigger: string;
	defaultSize: number;
	sizePresets: number[];
	insertFormat: InsertFormat;
	inlineDisplay: boolean;
	recentLimit: number;
	recentPaths: string[];
	usageCounts: Record<string, number>;
}

export const DEFAULT_SETTINGS: PluginSettings = {
	libraryFolder: "_memes",
	trigger: ":",
	defaultSize: 64,
	sizePresets: [32, 64, 128],
	insertFormat: "wikilink",
	inlineDisplay: false,
	recentLimit: 30,
	recentPaths: [],
	usageCounts: {},
};

export interface MemeMetaRecord {
	aliases: string[];
	tags: string[];
	favorite: boolean;
	source?: {
		provider: "local" | "zip" | "url" | "memegen" | "imgflip" | "klipy";
		url?: string;
		attribution?: string;
		fetchedAt?: string;
	};
}

export interface LibraryMetadataFile {
	version: 1;
	items: Record<string, MemeMetaRecord>;
}

export interface MemeEntry {
	path: string;
	relativePath: string;
	folder: string;
	filename: string;
	ext: SupportedImageExt;
	baseSlug: string;
	shortcode: string;
	hasConflict: boolean;
	aliases: string[];
	tags: string[];
	favorite: boolean;
	lastUsedRank: number;
	usageCount: number;
	searchTokens: string;
}

export interface SearchMatch {
	entry: MemeEntry;
	score: number;
	matchedAlias?: string;
}

export interface TriggerMatch {
	kind: "suggest" | "exact-close";
	startCh: number;
	endCh: number;
	query: string;
	sizeOverride?: number;
}

export interface ParsedZipImage {
	originalPath: string;
	filename: string;
	ext: SupportedImageExt;
	suggestedSlug: string;
	bytes: Uint8Array;
	hash: string;
}

export interface ZipParseResult {
	images: ParsedZipImage[];
	skippedCount: number;
	duplicateCount: number;
	rejectedPaths: string[];
	importedMeta?: Record<string, MemeMetaRecord>;
}
