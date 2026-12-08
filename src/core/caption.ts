/**
 * Wrap caption text into uppercase lines fitting within `maxCharsPerLine`.
 */
export function wrapCaptionLines(text: string, maxCharsPerLine: number): string[] {
	const cleaned = text.trim().toUpperCase();
	if (!cleaned) {
		return [];
	}

	const maxLen = Math.max(4, Math.floor(maxCharsPerLine));
	const lines: string[] = [];

	for (const paragraph of cleaned.split(/\r?\n/)) {
		const trimmed = paragraph.trim();
		if (!trimmed) continue;

		const words = trimmed.split(/\s+/);
		let current = "";

		for (const word of words) {
			if (word.length > maxLen) {
				if (current) {
					lines.push(current);
					current = "";
				}
				for (let i = 0; i < word.length; i += maxLen) {
					lines.push(word.slice(i, i + maxLen));
				}
				continue;
			}

			const candidate = current ? `${current} ${word}` : word;
			if (candidate.length <= maxLen) {
				current = candidate;
			} else {
				lines.push(current);
				current = word;
			}
		}

		if (current) {
			lines.push(current);
		}
	}

	return lines;
}
