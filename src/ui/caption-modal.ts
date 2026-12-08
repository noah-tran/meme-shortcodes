import { App, Modal, Notice, Setting } from "obsidian";
import { wrapCaptionLines } from "../core/caption";
import { slugifyShortcode } from "../core/slugify";
import { MemeEntry, PluginSettings } from "../types";
import { saveImageBytesToLibrary } from "../vault/file-ops";
import { LibraryIndex } from "../vault/library-index";

type FontScale = "small" | "medium" | "large";

const MAX_CANVAS_DIM = 1024;

export class CaptionMemeModal extends Modal {
	private index: LibraryIndex;
	private getSettings: () => PluginSettings;
	private selectedEntry: MemeEntry | null;
	private onCreated?: () => void;

	private topText = "";
	private bottomText = "";
	private fontScale: FontScale = "medium";
	private outputSlug = "";

	private canvasEl: HTMLCanvasElement | null = null;
	private gifNoteEl: HTMLElement | null = null;
	private loadedImage: HTMLImageElement | null = null;

	constructor(
		app: App,
		index: LibraryIndex,
		getSettings: () => PluginSettings,
		options?: {
			initialEntry?: MemeEntry;
			onCreated?: () => void;
		}
	) {
		super(app);
		this.index = index;
		this.getSettings = getSettings;
		const entries = this.index.getEntries();
		this.selectedEntry = options?.initialEntry ?? (entries.length > 0 ? entries[0] : null);
		this.outputSlug = this.selectedEntry ? `${this.selectedEntry.shortcode}-caption` : "meme-caption";
		this.onCreated = options?.onCreated;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass("meme-caption-modal");

		contentEl.createEl("h2", { text: "Create captioned meme" });

		const entries = this.index.getEntries();
		if (entries.length === 0 || !this.selectedEntry) {
			contentEl.createEl("p", {
				text: "No memes in your library yet. Add an image first.",
				cls: "meme-muted-text",
			});
			return;
		}

		const previewWrap = contentEl.createDiv({ cls: "meme-caption-preview" });
		this.canvasEl = previewWrap.createEl("canvas", { cls: "meme-caption-canvas" });
		this.gifNoteEl = contentEl.createDiv({
			text: "Animated GIFs are exported as a static PNG frame.",
			cls: "meme-muted-text meme-hidden",
		});

		let slugTextComponent: { setValue: (v: string) => void } | null = null;

		new Setting(contentEl)
			.setName("Base meme")
			.setDesc("Choose an existing image from your library.")
			.addDropdown((dd) => {
				for (const entry of entries) {
					dd.addOption(entry.relativePath, `:${entry.shortcode}:`);
				}
				dd.setValue(this.selectedEntry!.relativePath);
				dd.onChange((relPath) => {
					const next = this.index.getState().getByRelativePath(relPath) ?? null;
					this.selectedEntry = next;
					if (next) {
						this.outputSlug = `${next.shortcode}-caption`;
						slugTextComponent?.setValue(this.outputSlug);
					}
					this.loadSelectedImage();
				});
			});

		new Setting(contentEl)
			.setName("Top text")
			.addText((text) => {
				text.setPlaceholder("When the build passes").onChange((val) => {
					this.topText = val;
					this.redrawCanvas();
				});
			});

		new Setting(contentEl)
			.setName("Bottom text")
			.addText((text) => {
				text.setPlaceholder("On the first try").onChange((val) => {
					this.bottomText = val;
					this.redrawCanvas();
				});
			});

		new Setting(contentEl)
			.setName("Font size")
			.addDropdown((dd) => {
				dd.addOption("small", "Small")
					.addOption("medium", "Medium")
					.addOption("large", "Large")
					.setValue(this.fontScale)
					.onChange((val) => {
						this.fontScale =
							val === "small" || val === "large" ? val : "medium";
						this.redrawCanvas();
					});
			});

		new Setting(contentEl)
			.setName("Output shortcode")
			.setDesc("Saved as a new PNG file in your library folder.")
			.addText((text) => {
				slugTextComponent = text;
				text.setValue(this.outputSlug).onChange((val) => {
					this.outputSlug = val;
				});
			});

		const actions = contentEl.createDiv({ cls: "meme-modal-actions" });
		const cancelBtn = actions.createEl("button", { text: "Cancel" });
		cancelBtn.addEventListener("click", () => this.close());

		const saveBtn = actions.createEl("button", {
			text: "Save captioned meme",
			cls: "mod-cta",
		});
		saveBtn.addEventListener("click", () => {
			void this.handleSave(saveBtn);
		});

		this.loadSelectedImage();
	}

	private loadSelectedImage(): void {
		if (!this.selectedEntry) return;

		if (this.gifNoteEl) {
			this.gifNoteEl.toggleClass("meme-hidden", this.selectedEntry.ext !== "gif");
		}

		const url = this.index.getThumbnailUrl(this.selectedEntry);
		if (!url) return;

		const img = new Image();
		img.onload = () => {
			this.loadedImage = img;
			this.redrawCanvas();
		};
		img.src = url;
	}

	private redrawCanvas(): void {
		const canvas = this.canvasEl;
		const img = this.loadedImage;
		if (!canvas || !img) return;

		const scale = Math.min(1, MAX_CANVAS_DIM / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
		const width = Math.max(1, Math.round((img.naturalWidth || 256) * scale));
		const height = Math.max(1, Math.round((img.naturalHeight || 256) * scale));

		canvas.width = width;
		canvas.height = height;

		const ctx = canvas.getContext("2d");
		if (!ctx) return;

		ctx.clearRect(0, 0, width, height);
		ctx.drawImage(img, 0, 0, width, height);

		const ratio = this.fontScale === "small" ? 0.08 : this.fontScale === "large" ? 0.14 : 0.11;
		const fontSize = Math.max(16, Math.round(Math.min(width, height) * ratio));
		const maxChars = Math.max(8, Math.floor((width * 0.9) / (fontSize * 0.58)));

		ctx.font = `900 ${fontSize}px Impact, "Arial Black", sans-serif`;
		ctx.textAlign = "center";
		ctx.fillStyle = "#ffffff";
		ctx.strokeStyle = "#000000";
		ctx.lineJoin = "round";
		ctx.lineWidth = Math.max(3, Math.round(fontSize * 0.16));

		const lineHeight = Math.round(fontSize * 1.12);
		const pad = Math.round(fontSize * 0.35);

		const topLines = wrapCaptionLines(this.topText, maxChars);
		ctx.textBaseline = "top";
		topLines.forEach((line, idx) => {
			const y = pad + idx * lineHeight;
			ctx.strokeText(line, width / 2, y);
			ctx.fillText(line, width / 2, y);
		});

		const bottomLines = wrapCaptionLines(this.bottomText, maxChars);
		ctx.textBaseline = "bottom";
		bottomLines.forEach((line, idx) => {
			const offsetFromBottom = (bottomLines.length - 1 - idx) * lineHeight;
			const y = height - pad - offsetFromBottom;
			ctx.strokeText(line, width / 2, y);
			ctx.fillText(line, width / 2, y);
		});
	}

	private async handleSave(saveBtn: HTMLButtonElement): Promise<void> {
		if (!this.canvasEl || !this.loadedImage) {
			new Notice("Image is still loading.");
			return;
		}
		saveBtn.disabled = true;

		try {
			const blob = await new Promise<Blob | null>((resolve) => {
				this.canvasEl!.toBlob((b) => resolve(b), "image/png");
			});
			if (!blob) {
				throw new Error("Failed to render captioned PNG.");
			}
			const buf = await blob.arrayBuffer();
			const settings = this.getSettings();
			const slug = slugifyShortcode(this.outputSlug || "meme-caption");
			const res = await saveImageBytesToLibrary(
				this.app,
				settings.libraryFolder,
				slug,
				"png",
				new Uint8Array(buf),
				"suffix"
			);
			if (res.file) {
				new Notice(`Saved captioned meme to ${res.file.path}.`);
				this.onCreated?.();
				this.close();
			}
		} catch (err) {
			new Notice(err instanceof Error ? err.message : "Failed to save captioned meme.");
			saveBtn.disabled = false;
		}
	}

	onClose(): void {
		this.loadedImage = null;
		this.contentEl.empty();
	}
}
