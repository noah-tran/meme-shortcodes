import { describe, expect, it } from "vitest";
import { resolveShortcodeConflicts } from "../src/core/conflicts";
import {
	getSupportedExtension,
	normalizeAlias,
	normalizeVaultPath,
	slugifyFilename,
	slugifyShortcode,
} from "../src/core/slugify";

describe("slugify", () => {
	it("normalizes filenames and unicode diacritics", () => {
		expect(slugifyFilename("Doge_Wow.png")).toBe("doge-wow");
		expect(slugifyFilename("This Is Fine!!.gif")).toBe("this-is-fine");
		expect(slugifyFilename("Café_Pepe.webp")).toBe("cafe-pepe");
	});

	it("falls back to meme when stem has no ASCII alphanumeric chars", () => {
		expect(slugifyFilename("😂🔥.png")).toBe("meme");
		expect(slugifyShortcode("---")).toBe("meme");
	});

	it("normalizes aliases and returns null for empty aliases", () => {
		expect(normalizeAlias("  Big Brain! ")).toBe("big-brain");
		expect(normalizeAlias("🔥🔥")).toBeNull();
	});

	it("detects supported image extensions case-insensitively", () => {
		expect(getSupportedExtension("a/b/cat.PNG")).toBe("png");
		expect(getSupportedExtension("doge.jpeg")).toBe("jpeg");
		expect(getSupportedExtension("anim.webp")).toBe("webp");
		expect(getSupportedExtension("notes.md")).toBeNull();
		expect(getSupportedExtension("_meta.json")).toBeNull();
	});

	it("normalizes vault paths", () => {
		expect(normalizeVaultPath("\\_memes\\\\sub/doge.png/")).toBe("_memes/sub/doge.png");
	});
});

describe("resolveShortcodeConflicts", () => {
	it("resolves duplicate stems deterministically with -2, -3 suffixes", () => {
		const resolved = resolveShortcodeConflicts([
			{ relativePath: "b/doge.gif", filename: "doge.gif" },
			{ relativePath: "a/doge.png", filename: "doge.png" },
		]);

		expect(resolved.map((r) => [r.item.relativePath, r.shortcode, r.hasConflict])).toEqual([
			["a/doge.png", "doge", false],
			["b/doge.gif", "doge-2", true],
		]);
	});

	it("preserves naturally named -2 files and skips used suffixes", () => {
		const resolved = resolveShortcodeConflicts([
			{ relativePath: "doge.png", filename: "doge.png" },
			{ relativePath: "sub/doge.png", filename: "doge.png" },
			{ relativePath: "doge-2.png", filename: "doge-2.png" },
		]);

		const byPath = Object.fromEntries(resolved.map((r) => [r.item.relativePath, r]));
		expect(byPath["doge.png"].shortcode).toBe("doge");
		expect(byPath["doge.png"].hasConflict).toBe(false);
		expect(byPath["doge-2.png"].shortcode).toBe("doge-2");
		expect(byPath["doge-2.png"].hasConflict).toBe(false);
		expect(byPath["sub/doge.png"].shortcode).toBe("doge-3");
		expect(byPath["sub/doge.png"].hasConflict).toBe(true);
	});
});
