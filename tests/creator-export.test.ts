import { describe, expect, it } from "vitest";
import { wrapCaptionLines } from "../src/core/caption";
import { pickRandomMeme } from "../src/core/random";
import { buildZipPack } from "../src/core/zip-builder";
import { parseZipPack } from "../src/core/zip-parser";
import { LibraryMetadataFile } from "../src/types";

describe("wrapCaptionLines", () => {
	it("uppercases, preserves paragraphs, and wraps at word boundaries", () => {
		expect(wrapCaptionLines("  when the build passes  ", 12)).toEqual([
			"WHEN THE",
			"BUILD PASSES",
		]);
		expect(wrapCaptionLines("line one\nline two", 20)).toEqual([
			"LINE ONE",
			"LINE TWO",
		]);
		expect(wrapCaptionLines("supercalifragilistic", 8)).toEqual([
			"SUPERCAL",
			"IFRAGILI",
			"STIC",
		]);
		expect(wrapCaptionLines("   ", 10)).toEqual([]);
	});
});

describe("pickRandomMeme", () => {
	it("returns null for empty lists and selects deterministically with custom RNG", () => {
		expect(pickRandomMeme([])).toBeNull();
		const items = ["a", "b", "c"];
		expect(pickRandomMeme(items, () => 0)).toBe("a");
		expect(pickRandomMeme(items, () => 0.5)).toBe("b");
		expect(pickRandomMeme(items, () => 0.999)).toBe("c");
	});
});

describe("buildZipPack + parseZipPack round-trip", () => {
	it("packs images with filtered _meta.json and restores metadata on parse", async () => {
		const dogeBytes = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
		const catBytes = new Uint8Array([137, 80, 78, 71, 4, 5, 6]);

		const metadata: LibraryMetadataFile = {
			version: 1,
			items: {
				"reactions/doge.png": {
					aliases: ["shiba"],
					tags: ["classic"],
					favorite: true,
				},
				"unrelated/other.png": {
					aliases: ["ignored"],
					tags: [],
					favorite: false,
				},
			},
		};

		const zipBytes = await buildZipPack(
			[
				{ relativePath: "reactions/doge.png", bytes: dogeBytes },
				{ relativePath: "cat.png", bytes: catBytes },
			],
			metadata
		);

		const parsed = await parseZipPack(zipBytes);
		expect(parsed.images).toHaveLength(2);
		expect(parsed.importedMeta).toBeDefined();
		expect(parsed.importedMeta?.["reactions/doge.png"]).toEqual({
			aliases: ["shiba"],
			tags: ["classic"],
			favorite: true,
			source: undefined,
		});
		expect(parsed.importedMeta?.["unrelated/other.png"]).toBeUndefined();
	});
});
