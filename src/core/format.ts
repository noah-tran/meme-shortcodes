import { InsertFormat } from "../types";

export interface FormatMemeOptions {
	format: InsertFormat;
	linkTarget: string;
	vaultPath: string;
	shortcode: string;
	size: number;
	escapePipe?: boolean;
}

/**
 * Return true if the current Markdown line is a table row (starts with `|` after optional whitespace).
 */
export function isInsideMarkdownTableLine(lineText: string): boolean {
	const trimmed = lineText.trimStart();
	return trimmed.startsWith("|") && trimmed.length > 1;
}

/**
 * Format an image embed in either Obsidian wikilink or standard Markdown syntax.
 */
export function formatMemeEmbed(options: FormatMemeOptions): string {
	const { format, linkTarget, vaultPath, shortcode, size, escapePipe } = options;
	const hasSize = Number.isFinite(size) && size > 0;
	const sep = escapePipe ? "\\|" : "|";

	if (format === "markdown") {
		const encodedPath = encodeURI(vaultPath);
		return hasSize
			? `![${shortcode}${sep}${size}](${encodedPath})`
			: `![${shortcode}](${encodedPath})`;
	}

	return hasSize ? `![[${linkTarget}${sep}${size}]]` : `![[${linkTarget}]]`;
}
