export const SUPPORTED_EXTENSIONS = ["png", "jpg", "jpeg", "gif", "webp"] as const;

export type SupportedImageExt = (typeof SUPPORTED_EXTENSIONS)[number];

export type InsertFormat = "wikilink" | "markdown";

export interface PluginSettings {
	libraryFolder: string;
	trigger: string;
	defaultSize: number;
	sizePresets: number[];
	insertFormat: InsertFormat;
	recentLimit: number;
	recentPaths: string[];
}

export const DEFAULT_SETTINGS: PluginSettings = {
	libraryFolder: "_memes",
	trigger: ":",
	defaultSize: 64,
	sizePresets: [32, 64, 128],
	insertFormat: "wikilink",
	recentLimit: 30,
	recentPaths: [],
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
	filename: string;
	ext: SupportedImageExt;
	baseSlug: string;
	shortcode: string;
	hasConflict: boolean;
	aliases: string[];
	tags: string[];
	favorite: boolean;
	lastUsedRank: number;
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
}

export interface ParsedZipImage {
	originalPath: string;
	filename: string;
	ext: SupportedImageExt;
	suggestedSlug: string;
	bytes: Uint8Array;
}

export interface ZipParseResult {
	images: ParsedZipImage[];
	skippedCount: number;
	rejectedPaths: string[];
}
