import { zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { sha256Hex } from "../src/core/hash";
import { parseZipPack } from "../src/core/zip-parser";

describe("parseZipPack", () => {
	it("extracts valid images from nested folders and strips OS/non-image entries", async () => {
		const pngBytes = new Uint8Array([137, 80, 78, 71]);
		const gifBytes = new Uint8Array([71, 73, 70, 56, 57, 97]);
		const archive = zipSync({
			"pack/doge.png": pngBytes,
			"pack/animated/Blob Cat.gif": gifBytes,
			"__MACOSX/pack/._doge.png": pngBytes,
			".DS_Store": new Uint8Array([1, 2, 3]),
			"pack/README.txt": new Uint8Array([65, 66, 67]),
			"../evil.png": pngBytes,
		});

		const result = await parseZipPack(archive);
		expect(result.images).toHaveLength(2);
		expect(result.images.map((i) => i.suggestedSlug).sort()).toEqual(["blob-cat", "doge"]);
		expect(result.duplicateCount).toBe(0);
		expect(result.rejectedPaths).toContain("../evil.png");
		expect(result.skippedCount).toBe(4);
	});

	it("computes SHA-256 digests and deduplicates identical image bytes in zip packs", async () => {
		expect(sha256Hex(new Uint8Array(0))).toBe(
			"e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
		);
		expect(sha256Hex(new TextEncoder().encode("abc"))).toBe(
			"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
		);

		const sameBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
		const otherBytes = new Uint8Array([137, 80, 78, 71, 1, 2, 3, 4]);
		const archive = zipSync({
			"a/doge.png": sameBytes,
			"b/doge-copy.png": sameBytes,
			"c/cat.png": otherBytes,
		});

		const result = await parseZipPack(archive);
		expect(result.images).toHaveLength(2);
		expect(result.duplicateCount).toBe(1);
	});

	it("rejects archives exceeding max file count limit", async () => {
		const archive = zipSync({
			"a.png": new Uint8Array([1]),
			"b.png": new Uint8Array([1]),
			"c.png": new Uint8Array([1]),
		});

		await expect(
			parseZipPack(archive, {
				maxFileBytes: 1024,
				maxTotalBytes: 10240,
				maxFileCount: 2,
			})
		).rejects.toThrow(/exceeding the limit/);
	});
});
