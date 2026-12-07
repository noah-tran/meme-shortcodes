import { unzip } from "fflate";
import { ParsedZipImage, ZipParseResult } from "../types";
import { sha256Hex } from "./hash";
import { getBasename, getSupportedExtension, normalizeVaultPath, slugifyFilename } from "./slugify";

export interface ZipParserLimits {
	maxFileBytes: number;
	maxTotalBytes: number;
	maxFileCount: number;
}

export const DEFAULT_ZIP_LIMITS: ZipParserLimits = {
	maxFileBytes: 15 * 1024 * 1024,   // 15 MB per file
	maxTotalBytes: 150 * 1024 * 1024, // 150 MB total uncompressed
	maxFileCount: 2000,               // 2,000 files max
};

function isUnsafeZipPath(rawName: string): boolean {
	if (rawName.startsWith("/") || rawName.startsWith("\\")) {
		return true;
	}
	if (/^[a-zA-Z]:/.test(rawName)) {
		return true;
	}
	const segments = rawName.replace(/\\/g, "/").split("/");
	return segments.some((seg) => seg === "..");
}

function isIgnoredMetadataEntry(normalizedPath: string, filename: string): boolean {
	if (normalizedPath.startsWith("__MACOSX/") || normalizedPath.includes("/__MACOSX/")) {
		return true;
	}
	if (filename.startsWith(".")) {
		return true;
	}
	return false;
}

/**
 * Parse a .zip archive buffer (emoji.gg / slackmojis style packs) into validated image entries.
 */
export function parseZipPack(
	zipBytes: Uint8Array,
	limits: ZipParserLimits = DEFAULT_ZIP_LIMITS
): Promise<ZipParseResult> {
	return new Promise((resolve, reject) => {
		unzip(zipBytes, (err, entries) => {
			if (err) {
				reject(err);
				return;
			}

			const names = Object.keys(entries);
			if (names.length > limits.maxFileCount) {
				reject(
					new Error(
						`Zip archive contains ${names.length} entries, exceeding the limit of ${limits.maxFileCount}.`
					)
				);
				return;
			}

			const images: ParsedZipImage[] = [];
			const rejectedPaths: string[] = [];
			const seenHashes = new Set<string>();
			let skippedCount = 0;
			let duplicateCount = 0;
			let totalBytes = 0;

			for (const rawName of names) {
				// Skip directory entries.
				if (rawName.endsWith("/") || rawName.endsWith("\\")) {
					continue;
				}

				if (isUnsafeZipPath(rawName)) {
					rejectedPaths.push(rawName);
					skippedCount += 1;
					continue;
				}

				const normalized = normalizeVaultPath(rawName);
				const filename = getBasename(normalized);

				if (!filename || isIgnoredMetadataEntry(normalized, filename)) {
					skippedCount += 1;
					continue;
				}

				const ext = getSupportedExtension(filename);
				if (!ext) {
					skippedCount += 1;
					continue;
				}

				const data = entries[rawName];
				if (data.byteLength === 0) {
					skippedCount += 1;
					continue;
				}

				if (data.byteLength > limits.maxFileBytes) {
					rejectedPaths.push(rawName);
					skippedCount += 1;
					continue;
				}

				totalBytes += data.byteLength;
				if (totalBytes > limits.maxTotalBytes) {
					reject(
						new Error(
							`Zip archive uncompressed image data exceeds the ${Math.round(limits.maxTotalBytes / (1024 * 1024))} MB safety limit.`
						)
					);
					return;
				}

				const hash = sha256Hex(data);
				if (seenHashes.has(hash)) {
					duplicateCount += 1;
					continue;
				}
				seenHashes.add(hash);

				images.push({
					originalPath: normalized,
					filename,
					ext,
					suggestedSlug: slugifyFilename(filename),
					bytes: data,
					hash,
				});
			}

			resolve({ images, skippedCount, duplicateCount, rejectedPaths });
		});
	});
}
