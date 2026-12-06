import { InsertFormat } from "../types";

export interface FormatMemeOptions {
	format: InsertFormat;
	linkTarget: string;
	vaultPath: string;
	shortcode: string;
	size: number;
}

/**
 * Format an image embed in either Obsidian wikilink or standard Markdown syntax.
 */
export function formatMemeEmbed(options: FormatMemeOptions): string {
	const { format, linkTarget, vaultPath, shortcode, size } = options;
	const hasSize = Number.isFinite(size) && size > 0;

	if (format === "markdown") {
		const encodedPath = encodeURI(vaultPath);
		return hasSize
			? `![${shortcode}|${size}](${encodedPath})`
			: `![${shortcode}](${encodedPath})`;
	}

	return hasSize ? `![[${linkTarget}|${size}]]` : `![[${linkTarget}]]`;
}
