import { SUPPORTED_EXTENSIONS, SupportedImageExt } from "../types";

const COMBINING_DIACRITICS_RE = /[\u0300-\u036f]/g;
const NON_ALNUM_RUN_RE = /[^a-z0-9]+/g;
const EDGE_HYPHENS_RE = /^-+|-+$/g;

/** Normalize a vault-relative path using forward slashes and no leading/trailing slashes. */
export function normalizeVaultPath(path: string): string {
	return path
		.replace(/\\/g, "/")
		.replace(/\/{2,}/g, "/")
		.replace(/^\/+|\/+$/g, "");
}

/** Return the supported lowercase image extension, or null if unsupported. */
export function getSupportedExtension(filenameOrPath: string): SupportedImageExt | null {
	const normalized = normalizeVaultPath(filenameOrPath);
	const basename = getBasename(normalized);
	const dotIdx = basename.lastIndexOf(".");
	if (dotIdx <= 0 || dotIdx === basename.length - 1) {
		return null;
	}
	const ext = basename.slice(dotIdx + 1).toLowerCase();
	if ((SUPPORTED_EXTENSIONS as readonly string[]).includes(ext)) {
		return ext as SupportedImageExt;
	}
	return null;
}

/** Extract the final path segment (filename with extension). */
export function getBasename(path: string): string {
	const normalized = normalizeVaultPath(path);
	const slashIdx = normalized.lastIndexOf("/");
	return slashIdx === -1 ? normalized : normalized.slice(slashIdx + 1);
}

/** Strip the last file extension from a filename. */
export function stripExtension(filename: string): string {
	const base = getBasename(filename);
	const dotIdx = base.lastIndexOf(".");
	if (dotIdx <= 0) {
		return base;
	}
	return base.slice(0, dotIdx);
}

/** Slugify an arbitrary string into a lowercase ASCII shortcode (fallback "meme"). */
export function slugifyShortcode(raw: string): string {
	const ascii = raw
		.normalize("NFKD")
		.replace(COMBINING_DIACRITICS_RE, "")
		.toLowerCase()
		.replace(NON_ALNUM_RUN_RE, "-")
		.replace(EDGE_HYPHENS_RE, "");
	return ascii.length > 0 ? ascii : "meme";
}

/** Slugify a filename (ignoring its extension) into a shortcode. */
export function slugifyFilename(filename: string): string {
	return slugifyShortcode(stripExtension(filename));
}

/** Normalize an alias into a slugified token, or null if empty. */
export function normalizeAlias(raw: string): string | null {
	const ascii = raw
		.normalize("NFKD")
		.replace(COMBINING_DIACRITICS_RE, "")
		.toLowerCase()
		.replace(NON_ALNUM_RUN_RE, "-")
		.replace(EDGE_HYPHENS_RE, "");
	return ascii.length > 0 ? ascii : null;
}

/** Normalize a tag token (trimmed lowercase), or null if empty. */
export function normalizeTag(raw: string): string | null {
	const cleaned = raw.trim().toLowerCase().replace(/\s+/g, "-");
	return cleaned.length > 0 ? cleaned : null;
}
