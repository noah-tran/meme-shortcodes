import { MemeEntry, SearchMatch } from "../types";

/**
 * Compute an ordered subsequence fuzzy match score (0 if no match).
 * Higher score means tighter, earlier match.
 */
function subsequenceScore(target: string, query: string): number {
	if (query.length === 0 || query.length > target.length) {
		return 0;
	}

	let qIdx = 0;
	let firstMatch = -1;
	let lastMatch = -1;
	let gaps = 0;

	for (let tIdx = 0; tIdx < target.length && qIdx < query.length; tIdx++) {
		if (target[tIdx] === query[qIdx]) {
			if (firstMatch === -1) {
				firstMatch = tIdx;
			} else {
				gaps += tIdx - lastMatch - 1;
			}
			lastMatch = tIdx;
			qIdx += 1;
		}
	}

	if (qIdx < query.length) {
		return 0;
	}

	const compactnessBonus = Math.max(0, 60 - gaps * 4 - firstMatch * 2);
	return 150 + compactnessBonus;
}

function scoreEntry(entry: MemeEntry, q: string): { baseScore: number; matchedAlias?: string } {
	if (q.length === 0) {
		return { baseScore: 100 };
	}

	const sc = entry.shortcode;
	if (sc === q) {
		return { baseScore: 1000 };
	}

	for (const alias of entry.aliases) {
		if (alias === q) {
			return { baseScore: 900, matchedAlias: alias };
		}
	}

	if (sc.startsWith(q)) {
		return { baseScore: 700 };
	}

	for (const alias of entry.aliases) {
		if (alias.startsWith(q)) {
			return { baseScore: 600, matchedAlias: alias };
		}
	}

	if (sc.includes(q)) {
		return { baseScore: 450 };
	}

	for (const alias of entry.aliases) {
		if (alias.includes(q)) {
			return { baseScore: 350, matchedAlias: alias };
		}
	}

	for (const tag of entry.tags) {
		if (tag.includes(q)) {
			return { baseScore: 250 };
		}
	}

	const scFuzzy = subsequenceScore(sc, q);
	let bestAliasFuzzy = 0;
	let bestAlias: string | undefined;

	for (const alias of entry.aliases) {
		const s = subsequenceScore(alias, q);
		if (s > bestAliasFuzzy) {
			bestAliasFuzzy = s;
			bestAlias = alias;
		}
	}

	if (scFuzzy >= bestAliasFuzzy && scFuzzy > 0) {
		return { baseScore: scFuzzy };
	}
	if (bestAliasFuzzy > 0) {
		return { baseScore: bestAliasFuzzy - 10, matchedAlias: bestAlias };
	}

	return { baseScore: 0 };
}

function rankingBoost(entry: MemeEntry): number {
	const favBoost = entry.favorite ? 120 : 0;
	const recentBoost = entry.lastUsedRank >= 0 ? Math.max(0, 80 - entry.lastUsedRank * 2) : 0;
	return favBoost + recentBoost;
}

/**
 * Search and rank meme entries by match quality, favorites, and recency.
 */
export function searchMemes(
	entries: readonly MemeEntry[],
	query: string,
	limit = 10
): SearchMatch[] {
	const q = query.trim().toLowerCase();
	const matches: SearchMatch[] = [];

	for (const entry of entries) {
		const { baseScore, matchedAlias } = scoreEntry(entry, q);
		if (baseScore <= 0) {
			continue;
		}
		matches.push({
			entry,
			score: baseScore + rankingBoost(entry),
			matchedAlias,
		});
	}

	matches.sort((a, b) => {
		if (b.score !== a.score) {
			return b.score - a.score;
		}
		if (a.entry.shortcode.length !== b.entry.shortcode.length) {
			return a.entry.shortcode.length - b.entry.shortcode.length;
		}
		return a.entry.shortcode.localeCompare(b.entry.shortcode);
	});

	return limit > 0 ? matches.slice(0, limit) : matches;
}

/**
 * Find an exact case-insensitive match on shortcode or alias (for Slack-style `:doge:` instant insert).
 * Primary shortcodes take precedence over aliases.
 */
export function findExactMeme(entries: readonly MemeEntry[], query: string): MemeEntry | null {
	const q = query.trim().toLowerCase();
	if (q.length === 0) {
		return null;
	}

	const primary = entries.find((e) => e.shortcode === q);
	if (primary) {
		return primary;
	}

	const aliasMatches = entries.filter((e) => e.aliases.includes(q));
	if (aliasMatches.length === 0) {
		return null;
	}

	aliasMatches.sort((a, b) => {
		const boostDiff = rankingBoost(b) - rankingBoost(a);
		if (boostDiff !== 0) return boostDiff;
		return a.shortcode.localeCompare(b.shortcode);
	});

	return aliasMatches[0];
}
