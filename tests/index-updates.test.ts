import { describe, expect, it } from "vitest";
import { LibraryIndexState } from "../src/core/index-state";

describe("LibraryIndexState incremental updates", () => {
	it("filters non-images and files outside libraryFolder on rebuild", () => {
		const state = new LibraryIndexState("_memes");
		state.rebuild([
			"_memes/doge.png",
			"_memes/_meta.json",
			"_memes/readme.md",
			"attachments/other.png",
		]);

		expect(state.getEntries()).toHaveLength(1);
		expect(state.getEntries()[0].shortcode).toBe("doge");
	});

	it("handles create, delete, and rename with metadata migration", () => {
		const state = new LibraryIndexState("_memes", {
			version: 1,
			items: {
				"doge.png": { aliases: ["shiba"], tags: ["classic"], favorite: true },
			},
		});
		state.rebuild(["_memes/doge.png"]);

		expect(state.handleCreate("_memes/sub/doge.gif")).toBe(true);
		expect(state.getEntries()).toHaveLength(2);
		expect(state.getByRelativePath("sub/doge.gif")?.shortcode).toBe("doge-2");
		expect(state.getByRelativePath("sub/doge.gif")?.folder).toBe("sub");
		expect(state.getFolders()).toEqual(["sub"]);
		expect(state.getTags()).toEqual(["classic"]);

		// Rename within library migrates metadata.
		expect(state.handleRename("_memes/doge.png", "_memes/cheems.png")).toBe(true);
		const cheems = state.getByRelativePath("cheems.png");
		expect(cheems?.shortcode).toBe("cheems");
		expect(cheems?.aliases).toEqual(["shiba"]);
		expect(cheems?.favorite).toBe(true);

		// Move out of library removes from index.
		expect(state.handleRename("_memes/cheems.png", "archive/cheems.png")).toBe(true);
		expect(state.getByRelativePath("cheems.png")).toBeUndefined();
		expect(state.getEntries()).toHaveLength(1);
		// Remaining sub/doge.gif should now reclaim "doge".
		expect(state.getEntries()[0].shortcode).toBe("doge");

		// Delete removes from index.
		expect(state.handleDelete("_memes/sub/doge.gif")).toBe(true);
		expect(state.getEntries()).toHaveLength(0);
	});

	it("tracks usage counts, sorts most used, and migrates counts on rename/delete", () => {
		const state = new LibraryIndexState("_memes", undefined, ["a.png", "b.png"], {
			"a.png": 2,
			"b.png": 5,
		});
		state.rebuild(["_memes/a.png", "_memes/b.png", "_memes/c.png"]);

		expect(state.getMostUsedEntries().map((e) => [e.shortcode, e.usageCount])).toEqual([
			["b", 5],
			["a", 2],
		]);

		expect(state.handleRename("_memes/b.png", "_memes/b-renamed.png")).toBe(true);
		expect(state.getMostUsedEntries().map((e) => [e.shortcode, e.usageCount])).toEqual([
			["b-renamed", 5],
			["a", 2],
		]);

		expect(state.handleDelete("_memes/a.png")).toBe(true);
		expect(state.getMostUsedEntries().map((e) => e.shortcode)).toEqual(["b-renamed"]);
	});

	it("diffs dynamic favorite commands accurately", () => {
		const state = new LibraryIndexState("_memes", {
			version: 1,
			items: {
				"doge.png": { aliases: [], tags: [], favorite: true },
				"pepe.png": { aliases: [], tags: [], favorite: false },
			},
		});
		state.rebuild(["_memes/doge.png", "_memes/pepe.png"]);

		const registered = new Map<string, string>([
			["old.png", "insert-favorite-old"],
		]);

		const diff = state.diffFavoriteCommands(registered);
		expect(diff.toRemove).toEqual(["old.png"]);
		expect(diff.toAdd).toEqual([
			{ relativePath: "doge.png", shortcode: "doge", commandId: "insert-favorite-doge" },
		]);
	});

	it("rebuilds and searches 1,000+ items rapidly", () => {
		const paths = Array.from({ length: 1200 }, (_, i) => `_memes/item-${i}.png`);
		const state = new LibraryIndexState("_memes");

		const t0 = performance.now();
		state.rebuild(paths);
		const rebuildMs = performance.now() - t0;

		const t1 = performance.now();
		const hits = state.search("item-99", 10);
		const searchMs = performance.now() - t1;

		expect(state.getEntries()).toHaveLength(1200);
		expect(hits).toHaveLength(10);
		expect(rebuildMs).toBeLessThan(250);
		expect(searchMs).toBeLessThan(50);
	});
});
