import { TriggerMatch } from "../types";

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Determine if the cursor is inside YAML frontmatter, a fenced code block,
 * or an inline code span on the current line.
 */
export function isExcludedMarkdownContext(
	lines: readonly string[],
	cursorLine: number,
	cursorCh: number
): boolean {
	if (cursorLine < 0 || cursorLine >= lines.length) {
		return false;
	}

	// 1. YAML frontmatter (must open with --- on line 0).
	if (lines.length > 0 && lines[0].trim() === "---") {
		let frontmatterEnd = -1;
		for (let i = 1; i < lines.length; i++) {
			const trimmed = lines[i].trim();
			if (trimmed === "---" || trimmed === "...") {
				frontmatterEnd = i;
				break;
			}
		}
		if (frontmatterEnd === -1 || cursorLine <= frontmatterEnd) {
			return true;
		}
	}

	// 2. Fenced code blocks (``` or ~~~).
	let inFence = false;
	let fenceChar = "";
	let fenceLen = 0;

	for (let i = 0; i <= cursorLine; i++) {
		const trimmed = lines[i].trimStart();
		const match = /^(`{3,}|~{3,})/.exec(trimmed);
		if (match) {
			const marker = match[1];
			if (!inFence) {
				inFence = true;
				fenceChar = marker[0];
				fenceLen = marker.length;
				if (i === cursorLine) {
					return true;
				}
			} else if (marker[0] === fenceChar && marker.length >= fenceLen && trimmed.slice(marker.length).trim() === "") {
				if (i === cursorLine) {
					return true;
				}
				inFence = false;
				fenceChar = "";
				fenceLen = 0;
			}
		}
	}

	if (inFence) {
		return true;
	}

	// 3. Inline code span on cursor line before cursorCh.
	const prefix = lines[cursorLine].slice(0, cursorCh);
	let backtickRun = 0;
	let openRun = 0;
	for (let i = 0; i < prefix.length; i++) {
		if (prefix[i] === "`") {
			backtickRun += 1;
		} else if (backtickRun > 0) {
			if (openRun === 0) {
				openRun = backtickRun;
			} else if (backtickRun === openRun) {
				openRun = 0;
			}
			backtickRun = 0;
		}
	}
	if (backtickRun > 0) {
		if (openRun === 0) {
			openRun = backtickRun;
		} else if (backtickRun === openRun) {
			openRun = 0;
		}
	}

	return openRun > 0;
}

/**
 * Parse inline shortcode trigger from the current line text before the cursor.
 * - Trigger must be at start-of-line or preceded by whitespace.
 * - Query must be >= 2 non-whitespace characters and must not contain the trigger string.
 * - Ignores times (10:30), URLs (https:), prose labels (Label: text), and excluded contexts.
 */
export function parseTriggerContext(
	lineBeforeCursor: string,
	trigger: string,
	inExcludedContext = false
): TriggerMatch | null {
	if (inExcludedContext || !trigger || /\s/.test(trigger)) {
		return null;
	}

	const escaped = escapeRegExp(trigger);

	// 1. Check closing-trigger exact match (e.g., ":doge:" or ";;doge;;").
	const closeRegex = new RegExp(`(?:^|\\s)(${escaped})([^\\s]{2,})(${escaped})$`);
	const closeMatch = closeRegex.exec(lineBeforeCursor);
	if (closeMatch) {
		const query = closeMatch[2];
		if (!query.includes(trigger)) {
			const fullMatchStart = closeMatch.index;
			const leadingSpaceLen = closeMatch[0].startsWith(trigger) ? 0 : 1;
			return {
				kind: "exact-close",
				startCh: fullMatchStart + leadingSpaceLen,
				endCh: lineBeforeCursor.length,
				query,
			};
		}
	}

	// 2. Check open popover trigger (e.g., ":do" or "hello :doge").
	const openRegex = new RegExp(`(?:^|\\s)(${escaped})([^\\s]{2,})$`);
	const openMatch = openRegex.exec(lineBeforeCursor);
	if (openMatch) {
		const query = openMatch[2];
		if (!query.includes(trigger)) {
			const fullMatchStart = openMatch.index;
			const leadingSpaceLen = openMatch[0].startsWith(trigger) ? 0 : 1;
			return {
				kind: "suggest",
				startCh: fullMatchStart + leadingSpaceLen,
				endCh: lineBeforeCursor.length,
				query,
			};
		}
	}

	return null;
}
