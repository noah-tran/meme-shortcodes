import { App, normalizePath, TFile, TFolder } from "obsidian";
import { slugifyShortcode } from "../core/slugify";
import { SupportedImageExt } from "../types";

export async function ensureFolderExists(app: App, folderPath: string): Promise<void> {
	const normalized = normalizePath(folderPath);
	if (!normalized) return;

	const parts = normalized.split("/");
	let current = "";
	for (const part of parts) {
		current = current ? `${current}/${part}` : part;
		const existing = app.vault.getAbstractFileByPath(current);
		if (!existing) {
			await app.vault.createFolder(current);
		} else if (!(existing instanceof TFolder)) {
			throw new Error(`Path "${current}" exists and is not a folder.`);
		}
	}
}

export async function saveImageBytesToLibrary(
	app: App,
	libraryFolder: string,
	desiredSlug: string,
	ext: SupportedImageExt,
	bytes: Uint8Array,
	conflictStrategy: "suffix" | "skip" = "suffix"
): Promise<{ file: TFile | null; skipped: boolean }> {
	await ensureFolderExists(app, libraryFolder);
	const baseSlug = slugifyShortcode(desiredSlug);

	let candidateName = `${baseSlug}.${ext}`;
	let targetPath = normalizePath(`${libraryFolder}/${candidateName}`);
	let existing = app.vault.getAbstractFileByPath(targetPath);

	if (existing && conflictStrategy === "skip") {
		return { file: null, skipped: true };
	}

	let suffix = 2;
	while (existing) {
		candidateName = `${baseSlug}-${suffix}.${ext}`;
		targetPath = normalizePath(`${libraryFolder}/${candidateName}`);
		existing = app.vault.getAbstractFileByPath(targetPath);
		suffix += 1;
	}

	const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
	const created = await app.vault.createBinary(targetPath, arrayBuffer);
	return { file: created, skipped: false };
}

export async function renameMemeInVault(
	app: App,
	file: TFile,
	newSlug: string
): Promise<string> {
	const safeSlug = slugifyShortcode(newSlug);
	const parentPath = file.parent ? file.parent.path : "";
	const ext = file.extension.toLowerCase();
	const nextPath = parentPath
		? normalizePath(`${parentPath}/${safeSlug}.${ext}`)
		: normalizePath(`${safeSlug}.${ext}`);

	if (nextPath === file.path) {
		return file.path;
	}

	if (app.vault.getAbstractFileByPath(nextPath)) {
		throw new Error(`A file already exists at "${nextPath}".`);
	}

	await app.fileManager.renameFile(file, nextPath);
	return nextPath;
}

export async function trashMemeInVault(app: App, file: TFile): Promise<void> {
	await app.fileManager.trashFile(file);
}
