import { describe, expect, it } from "vitest";
import { formatMemeEmbed, isInsideMarkdownTableLine } from "../src/core/format";
import { findExactMeme, searchMemes } from "../src/core/search";
import { MemeEntry } from "../src/types";

function makeEntry(overrides: Partial<MemeEntry> & { shortcode: string }): MemeEntry {
	return {
		path: `_memes/${overrides.shortcode}.png`,
		relativePath: `${overrides.shortcode}.png`,
		folder: "",
		filename: `${overrides.shortcode}.png`,
		ext: "png",
		baseSlug: overrides.shortcode,
		hasConflict: false,
		aliases: [],
		tags: [],
		favorite: false,
		lastUsedRank: -1,
		usageCount: 0,
		searchTokens: overrides.shortcode,
		...overrides,
	};
}

describe("searchMemes", () => {
	it("ranks exact > prefix > substring > subsequence and boosts favorites/recents", () => {
		const entries = [
			makeEntry({ shortcode: "doge-happy" }),
			makeEntry({ shortcode: "doge-sad", favorite: true }),
			makeEntry({ shortcode: "doge" }),
			makeEntry({ shortcode: "super-doge", lastUsedRank: 0 }),
			makeEntry({ shortcode: "cat", aliases: ["doge-alias"] }),
		];

		const results = searchMemes(entries, "doge", 10);
		expect(results[0].entry.shortcode).toBe("doge");
		expect(results[1].entry.shortcode).toBe("doge-sad");
		expect(results[2].entry.shortcode).toBe("doge-happy");
		expect(results[3].entry.shortcode).toBe("cat");
		expect(results[3].matchedAlias).toBe("doge-alias");
		expect(results[4].entry.shortcode).toBe("super-doge");
	});

	it("caps results to the requested limit (default 10)", () => {
		const entries = Array.from({ length: 25 }, (_, i) =>
			makeEntry({ shortcode: `meme-${i}` })
		);
		expect(searchMemes(entries, "meme", 10)).toHaveLength(10);
	});

	it("finds exact shortcode or alias for closing-colon instant insert", () => {
		const entries = [
			makeEntry({ shortcode: "cat", aliases: ["kitty"] }),
			makeEntry({ shortcode: "doge" }),
		];
		expect(findExactMeme(entries, "DOGE")?.shortcode).toBe("doge");
		expect(findExactMeme(entries, "kitty")?.shortcode).toBe("cat");
		expect(findExactMeme(entries, "missing")).toBeNull();
	});
});

describe("formatMemeEmbed", () => {
	it("formats wikilink and markdown embeds with and without size", () => {
		expect(
			formatMemeEmbed({
				format: "wikilink",
				linkTarget: "doge.png",
				vaultPath: "_memes/doge.png",
				shortcode: "doge",
				size: 64,
			})
		).toBe("![[doge.png|64]]");

		expect(
			formatMemeEmbed({
				format: "wikilink",
				linkTarget: "doge.png",
				vaultPath: "_memes/doge.png",
				shortcode: "doge",
				size: 0,
			})
		).toBe("![[doge.png]]");

		expect(
			formatMemeEmbed({
				format: "markdown",
				linkTarget: "doge 1.png",
				vaultPath: "_memes/doge 1.png",
				shortcode: "doge-1",
				size: 32,
			})
		).toBe("![doge-1|32](_memes/doge%201.png)");
	});

	it("escapes pipe when inside a markdown table", () => {
		expect(isInsideMarkdownTableLine("| col1 | :doge |")).toBe(true);
		expect(isInsideMarkdownTableLine("  | cell")).toBe(true);
		expect(isInsideMarkdownTableLine("normal text")).toBe(false);
		expect(isInsideMarkdownTableLine("foo | bar")).toBe(false);
		expect(isInsideMarkdownTableLine("")).toBe(false);
		expect(isInsideMarkdownTableLine("|")).toBe(false);

		expect(
			formatMemeEmbed({
				format: "wikilink",
				linkTarget: "doge.png",
				vaultPath: "_memes/doge.png",
				shortcode: "doge",
				size: 64,
				escapePipe: true,
			})
		).toBe("![[doge.png\\|64]]");

		expect(
			formatMemeEmbed({
				format: "markdown",
				linkTarget: "doge.png",
				vaultPath: "_memes/doge.png",
				shortcode: "doge",
				size: 64,
				escapePipe: true,
			})
		).toBe("![doge\\|64](_memes/doge.png)");

		expect(
			formatMemeEmbed({
				format: "wikilink",
				linkTarget: "doge.png",
				vaultPath: "_memes/doge.png",
				shortcode: "doge",
				size: 0,
				escapePipe: true,
			})
		).toBe("![[doge.png]]");
	});
});
