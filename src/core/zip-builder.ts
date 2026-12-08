import { zip, Zippable } from "fflate";
import { LibraryMetadataFile } from "../types";

export interface ZipExportEntry {
	relativePath: string;
	bytes: Uint8Array;
}

/**
 * Build a portable .zip pack containing image files and optional filtered `_meta.json`.
 */
export function buildZipPack(
	entries: readonly ZipExportEntry[],
	metadata?: LibraryMetadataFile
): Promise<Uint8Array> {
	return new Promise((resolve, reject) => {
		const files: Zippable = {};
		const exportedPaths = new Set<string>();

		for (const entry of entries) {
			files[entry.relativePath] = [entry.bytes, { level: 0 }];
			exportedPaths.add(entry.relativePath);
		}

		if (metadata) {
			const filteredItems: LibraryMetadataFile["items"] = {};
			for (const relPath of exportedPaths) {
				const rec = metadata.items[relPath];
				if (rec) {
					filteredItems[relPath] = rec;
				}
			}
			if (Object.keys(filteredItems).length > 0) {
				const payload: LibraryMetadataFile = {
					version: 1,
					items: filteredItems,
				};
				const encoded = new TextEncoder().encode(JSON.stringify(payload, null, 2));
				files["_meta.json"] = [encoded, { level: 6 }];
			}
		}

		zip(files, (err, out) => {
			if (err) {
				reject(err);
				return;
			}
			resolve(out);
		});
	});
}
