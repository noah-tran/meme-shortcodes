import { App, Modal, Notice, Setting } from "obsidian";
import { sha256Hex } from "../core/hash";
import { getSupportedExtension, slugifyFilename, slugifyShortcode } from "../core/slugify";
import { parseZipPack } from "../core/zip-parser";
import { PluginSettings, SupportedImageExt } from "../types";
import { saveImageBytesToLibrary } from "../vault/file-ops";
import { LibraryIndex } from "../vault/library-index";

type AddTab = "file" | "paste" | "zip";

const MIME_TO_EXT: Record<string, SupportedImageExt> = {
	"image/png": "png",
	"image/jpeg": "jpeg",
	"image/jpg": "jpg",
	"image/gif": "gif",
	"image/webp": "webp",
};

export function mimeTypeToExt(mime: string): SupportedImageExt | null {
	return MIME_TO_EXT[mime.toLowerCase()] ?? null;
}

export class AddMemeModal extends Modal {
	private index: LibraryIndex;
	private getSettings: () => PluginSettings;
	private initialTab: AddTab;
	private onAdded?: () => void;

	private activeTab: AddTab;
	private pendingBytes: Uint8Array | null = null;
	private pendingExt: SupportedImageExt | null = null;
	private desiredSlug = "";
	private conflictStrategy: "suffix" | "skip" = "suffix";
	private skipDuplicateContent = true;

	private bodyEl: HTMLElement | null = null;
	private pasteHandler: ((evt: ClipboardEvent) => void) | null = null;

	constructor(
		app: App,
		index: LibraryIndex,
		getSettings: () => PluginSettings,
		options?: {
			initialTab?: AddTab;
			onAdded?: () => void;
		}
	) {
		super(app);
		this.index = index;
		this.getSettings = getSettings;
		this.initialTab = options?.initialTab ?? "file";
		this.activeTab = this.initialTab;
		this.onAdded = options?.onAdded;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass("meme-add-modal");

		contentEl.createEl("h2", { text: "Add meme" });

		const tabsEl = contentEl.createDiv({ cls: "meme-tabs" });
		const tabDefs: Array<{ id: AddTab; label: string }> = [
			{ id: "file", label: "File or drop" },
			{ id: "paste", label: "Paste" },
			{ id: "zip", label: "Import zip" },
		];

		const renderTabs = () => {
			tabsEl.empty();
			for (const tab of tabDefs) {
				const btn = tabsEl.createEl("button", {
					text: tab.label,
					cls: this.activeTab === tab.id ? "meme-tab is-active" : "meme-tab",
				});
				btn.addEventListener("click", () => {
					this.activeTab = tab.id;
					renderTabs();
					this.renderBody();
				});
			}
		};

		this.bodyEl = contentEl.createDiv({ cls: "meme-add-body" });
		renderTabs();
		this.renderBody();

		this.pasteHandler = (evt: ClipboardEvent) => {
			if (this.activeTab !== "paste") return;
			const items = evt.clipboardData?.items;
			if (!items) return;
			for (let i = 0; i < items.length; i++) {
				const item = items[i];
				const ext = mimeTypeToExt(item.type);
				if (ext) {
					const blob = item.getAsFile();
					if (blob) {
						evt.preventDefault();
						void blob.arrayBuffer().then((buf) => {
							this.pendingBytes = new Uint8Array(buf);
							this.pendingExt = ext;
							if (!this.desiredSlug) {
								this.desiredSlug = "pasted-meme";
							}
							this.renderBody();
						});
						return;
					}
				}
			}
			new Notice("No supported image found on clipboard.");
		};
		window.addEventListener("paste", this.pasteHandler);
	}

	private renderBody(): void {
		if (!this.bodyEl) return;
		this.bodyEl.empty();

		if (this.activeTab === "file") {
			this.renderFileTab(this.bodyEl);
		} else if (this.activeTab === "paste") {
			this.renderPasteTab(this.bodyEl);
		} else {
			this.renderZipTab(this.bodyEl);
		}
	}

	private renderFileTab(container: HTMLElement): void {
		const dropZone = container.createDiv({ cls: "meme-dropzone" });
		dropZone.createDiv({
			text: "Drag and drop an image here, or choose a file.",
			cls: "meme-dropzone-text",
		});

		const fileInput = dropZone.createEl("input", {
			cls: "meme-hidden-input",
			attr: {
				type: "file",
				accept: ".png,.jpg,.jpeg,.gif,.webp,image/png,image/jpeg,image/gif,image/webp",
			},
		});

		const pickBtn = dropZone.createEl("button", { text: "Choose image file" });
		pickBtn.addEventListener("click", () => fileInput.click());

		fileInput.addEventListener("change", () => {
			const file = fileInput.files?.[0];
			if (file) {
				void this.loadBrowserFile(file);
			}
		});

		dropZone.addEventListener("dragover", (evt) => {
			evt.preventDefault();
			dropZone.addClass("is-dragover");
		});
		dropZone.addEventListener("dragleave", () => {
			dropZone.removeClass("is-dragover");
		});
		dropZone.addEventListener("drop", (evt) => {
			evt.preventDefault();
			dropZone.removeClass("is-dragover");
			const file = evt.dataTransfer?.files?.[0];
			if (file) {
				void this.loadBrowserFile(file);
			}
		});

		this.renderPendingImageForm(container);
	}

	private renderPasteTab(container: HTMLElement): void {
		const pasteBox = container.createDiv({ cls: "meme-dropzone" });
		pasteBox.createDiv({
			text: "Press Ctrl+V / Cmd+V anywhere in this dialog, or paste into the box below on mobile.",
			cls: "meme-dropzone-text",
		});

		const pasteInput = pasteBox.createEl("input", {
			cls: "meme-paste-input",
			attr: {
				type: "text",
				placeholder: "Tap here and paste an image...",
				"aria-label": "Paste an image here",
			},
		});
		pasteInput.addEventListener("input", () => {
			pasteInput.value = "";
		});
		window.setTimeout(() => pasteInput.focus(), 20);

		this.renderPendingImageForm(container);
	}

	private renderZipTab(container: HTMLElement): void {
		container.createEl("p", {
			text: "Import a .zip meme or emoji pack (supports nested folders; ignores __MACOSX and non-image files).",
			cls: "meme-muted-text",
		});

		new Setting(container)
			.setName("Duplicate filenames")
			.setDesc("Choose what to do when an imported file matches an existing filename.")
			.addDropdown((dd) => {
				dd.addOption("suffix", "Auto-suffix (-2, -3)")
					.addOption("skip", "Skip duplicates")
					.setValue(this.conflictStrategy)
					.onChange((val) => {
						this.conflictStrategy = val === "skip" ? "skip" : "suffix";
					});
			});

		new Setting(container)
			.setName("Skip duplicate images")
			.setDesc("Skip images whose content matches an image already in your library.")
			.addToggle((toggle) => {
				toggle.setValue(this.skipDuplicateContent).onChange((val) => {
					this.skipDuplicateContent = val;
				});
			});

		const zipInput = container.createEl("input", {
			cls: "meme-hidden-input",
			attr: { type: "file", accept: ".zip,application/zip" },
		});

		const statusEl = container.createDiv({ cls: "meme-zip-status" });
		const pickZipBtn = container.createEl("button", {
			text: "Choose .zip pack",
			cls: "mod-cta",
		});
		pickZipBtn.addEventListener("click", () => zipInput.click());

		zipInput.addEventListener("change", () => {
			const file = zipInput.files?.[0];
			if (!file) return;
			void this.handleZipImport(file, statusEl, pickZipBtn);
		});
	}

	private async loadBrowserFile(file: File): Promise<void> {
		const ext = getSupportedExtension(file.name) ?? mimeTypeToExt(file.type);
		if (!ext) {
			new Notice("Unsupported image format. Use png, jpg, gif, or webp.");
			return;
		}
		const buf = await file.arrayBuffer();
		this.pendingBytes = new Uint8Array(buf);
		this.pendingExt = ext;
		this.desiredSlug = slugifyFilename(file.name);
		this.renderBody();
	}

	private renderPendingImageForm(container: HTMLElement): void {
		if (!this.pendingBytes || !this.pendingExt) {
			return;
		}

		const formWrap = container.createDiv({ cls: "meme-pending-form" });
		const previewUrl = URL.createObjectURL(
			new Blob([this.pendingBytes.buffer.slice(this.pendingBytes.byteOffset, this.pendingBytes.byteOffset + this.pendingBytes.byteLength) as ArrayBuffer])
		);

		const previewImg = formWrap.createEl("img", {
			cls: "meme-pending-img",
			attr: { src: previewUrl, alt: "Preview" },
		});
		previewImg.addEventListener("load", () => URL.revokeObjectURL(previewUrl), { once: true });

		const previewLabel = formWrap.createDiv({ cls: "meme-shortcode-preview" });
		const updatePreview = (raw: string) => {
			const slug = slugifyShortcode(raw);
			const conflict = this.index.getEntries().some((e) => e.shortcode === slug);
			previewLabel.setText(
				conflict
					? `Shortcode: :${slug}: (conflict detected — will auto-suffix)`
					: `Shortcode: :${slug}:`
			);
		};
		updatePreview(this.desiredSlug || "meme");

		new Setting(formWrap)
			.setName("Shortcode")
			.setDesc("Saved filename will be slugified automatically.")
			.addText((text) => {
				text.setValue(this.desiredSlug).onChange((val) => {
					this.desiredSlug = val;
					updatePreview(val);
				});
				window.setTimeout(() => text.inputEl.focus(), 20);
			});

		const actions = formWrap.createDiv({ cls: "meme-modal-actions" });
		const saveBtn = actions.createEl("button", {
			text: "Save to library",
			cls: "mod-cta",
		});
		saveBtn.addEventListener("click", () => {
			void this.savePendingImage(saveBtn);
		});
	}

	private async savePendingImage(saveBtn: HTMLButtonElement): Promise<void> {
		if (!this.pendingBytes || !this.pendingExt) return;
		saveBtn.disabled = true;
		try {
			const settings = this.getSettings();
			const slug = slugifyShortcode(this.desiredSlug || "meme");
			const result = await saveImageBytesToLibrary(
				this.app,
				settings.libraryFolder,
				slug,
				this.pendingExt,
				this.pendingBytes,
				"suffix"
			);
			if (result.file) {
				new Notice(`Saved meme to ${result.file.path}.`);
				this.onAdded?.();
				this.close();
			}
		} catch (err) {
			new Notice(err instanceof Error ? err.message : "Failed to save meme.");
			saveBtn.disabled = false;
		}
	}

	private async handleZipImport(
		file: File,
		statusEl: HTMLElement,
		pickZipBtn: HTMLButtonElement
	): Promise<void> {
		pickZipBtn.disabled = true;
		statusEl.setText("Reading zip archive...");

		try {
			const buf = await file.arrayBuffer();
			const parsed = await parseZipPack(new Uint8Array(buf));
			if (parsed.images.length === 0) {
				statusEl.setText("No supported images found in this zip archive.");
				pickZipBtn.disabled = false;
				return;
			}

			const settings = this.getSettings();
			const existingHashes = new Set<string>();
			if (this.skipDuplicateContent) {
				const entries = this.index.getEntries();
				statusEl.setText(`Checking ${entries.length} existing memes for duplicates...`);
				for (const entry of entries) {
					const tfile = this.index.getTFile(entry);
					if (tfile) {
						const raw = await this.app.vault.readBinary(tfile);
						existingHashes.add(sha256Hex(new Uint8Array(raw)));
					}
				}
			}

			let imported = 0;
			let duplicateSkipped = parsed.duplicateCount;
			let otherSkipped = parsed.skippedCount;

			for (let i = 0; i < parsed.images.length; i++) {
				const img = parsed.images[i];
				statusEl.setText(`Importing ${i + 1} of ${parsed.images.length}...`);

				if (this.skipDuplicateContent && existingHashes.has(img.hash)) {
					duplicateSkipped += 1;
					continue;
				}

				const res = await saveImageBytesToLibrary(
					this.app,
					settings.libraryFolder,
					img.suggestedSlug,
					img.ext,
					img.bytes,
					this.conflictStrategy
				);
				if (res.skipped) {
					otherSkipped += 1;
				} else {
					imported += 1;
					if (this.skipDuplicateContent) {
						existingHashes.add(img.hash);
					}
					if (res.file && parsed.importedMeta) {
						const importedRecord =
							parsed.importedMeta[img.originalPath] ??
							parsed.importedMeta[img.filename];
						const relPath = this.index.getState().toRelativePath(res.file.path);
						if (importedRecord && relPath) {
							this.index.getState().handleCreate(res.file.path);
							this.index.updateEntryMeta(relPath, importedRecord);
						}
					}
				}
			}

			const parts: string[] = [];
			if (duplicateSkipped > 0) parts.push(`${duplicateSkipped} duplicates skipped`);
			if (otherSkipped > 0) parts.push(`${otherSkipped} other skipped`);
			const suffix = parts.length > 0 ? ` (${parts.join(", ")})` : "";
			new Notice(`Imported ${imported} memes${suffix}.`);
			this.onAdded?.();
			this.close();
		} catch (err) {
			const msg = err instanceof Error ? err.message : "Failed to import zip archive.";
			statusEl.setText(msg);
			new Notice(msg);
			pickZipBtn.disabled = false;
		}
	}

	onClose(): void {
		if (this.pasteHandler) {
			window.removeEventListener("paste", this.pasteHandler);
			this.pasteHandler = null;
		}
		this.contentEl.empty();
	}
}
