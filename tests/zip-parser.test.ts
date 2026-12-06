import { zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { parseZipPack } from "../src/core/zip-parser";

describe("parseZipPack", () => {
	it("extracts valid images from nested folders and strips OS/non-image entries", async () => {
		const pngBytes = new Uint8Array([137, 80, 78, 71]);
		const archive = zipSync({
			"pack/doge.png": pngBytes,
			"pack/animated/Blob Cat.gif": pngBytes,
			"__MACOSX/pack/._doge.png": pngBytes,
			".DS_Store": new Uint8Array([1, 2, 3]),
			"pack/README.txt": new Uint8Array([65, 66, 67]),
			"../evil.png": pngBytes,
		});

		const result = await parseZipPack(archive);
		expect(result.images).toHaveLength(2);
		expect(result.images.map((i) => i.suggestedSlug).sort()).toEqual(["blob-cat", "doge"]);
		expect(result.rejectedPaths).toContain("../evil.png");
		expect(result.skippedCount).toBe(4);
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
