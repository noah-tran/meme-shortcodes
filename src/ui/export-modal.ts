import { App, Modal, Notice, Setting } from "obsidian";
import { slugifyShortcode } from "../core/slugify";
import { buildZipPack, ZipExportEntry } from "../core/zip-builder";
import { MemeEntry } from "../types";
import { LibraryIndex } from "../vault/library-index";

export class ExportPackModal extends Modal {
	private index: LibraryIndex;
	private scopeKey = "all";
	private includeMetadata = true;
	private statusEl: HTMLElement | null = null;

	constructor(app: App, index: LibraryIndex) {
		super(app);
		this.index = index;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass("meme-export-modal");

		contentEl.createEl("h2", { text: "Export meme pack" });

		const entries = this.index.getEntries();
		if (entries.length === 0) {
			contentEl.createEl("p", {
				text: "No memes in your library yet.",
				cls: "meme-muted-text",
			});
			return;
		}

		const folders = this.index.getFolders();
		const tags = this.index.getTags();

		new Setting(contentEl)
			.setName("Export scope")
			.setDesc("Choose which memes to include in the .zip archive.")
			.addDropdown((dd) => {
				dd.addOption("all", "All memes");
				dd.addOption("favorites", "Favorites only");
				for (const folder of folders) {
					dd.addOption(`folder:${folder}`, `Folder: ${folder}/`);
				}
				for (const tag of tags) {
					dd.addOption(`tag:${tag}`, `Tag: #${tag}`);
				}
				dd.setValue(this.scopeKey);
				dd.onChange((val) => {
					this.scopeKey = val;
					this.updateCountStatus();
				});
			});

		new Setting(contentEl)
			.setName("Include metadata")
			.setDesc("Bundle aliases, tags, and favorites in _meta.json for easy re-import.")
			.addToggle((toggle) => {
				toggle.setValue(this.includeMetadata).onChange((val) => {
					this.includeMetadata = val;
				});
			});

		this.statusEl = contentEl.createDiv({ cls: "meme-zip-status" });
		this.updateCountStatus();

		const actions = contentEl.createDiv({ cls: "meme-modal-actions" });
		const cancelBtn = actions.createEl("button", { text: "Cancel" });
		cancelBtn.addEventListener("click", () => this.close());

		const exportBtn = actions.createEl("button", {
			text: "Export .zip pack",
			cls: "mod-cta",
		});
		exportBtn.addEventListener("click", () => {
			void this.handleExport(exportBtn);
		});
	}

	private getMatchingEntries(): MemeEntry[] {
		const all = this.index.getEntries();
		if (this.scopeKey === "favorites") {
			return all.filter((e) => e.favorite);
		}
		if (this.scopeKey.startsWith("folder:")) {
			const folder = this.scopeKey.slice("folder:".length);
			return all.filter((e) => e.folder === folder);
		}
		if (this.scopeKey.startsWith("tag:")) {
			const tag = this.scopeKey.slice("tag:".length);
			return all.filter((e) => e.tags.includes(tag));
		}
		return [...all];
	}

	private updateCountStatus(): void {
		if (!this.statusEl) return;
		const count = this.getMatchingEntries().length;
		this.statusEl.setText(`${count} ${count === 1 ? "meme" : "memes"} selected for export.`);
	}

	private async handleExport(exportBtn: HTMLButtonElement): Promise<void> {
		const matching = this.getMatchingEntries();
		if (matching.length === 0) {
			new Notice("No memes match the selected export scope.");
			return;
		}

		exportBtn.disabled = true;
		try {
			const zipEntries: ZipExportEntry[] = [];
			for (let i = 0; i < matching.length; i++) {
				const entry = matching[i];
				this.statusEl?.setText(`Reading ${i + 1} of ${matching.length}...`);
				const tfile = this.index.getTFile(entry);
				if (!tfile) continue;
				const buf = await this.app.vault.readBinary(tfile);
				zipEntries.push({
					relativePath: entry.relativePath,
					bytes: new Uint8Array(buf),
				});
			}

			this.statusEl?.setText("Building .zip archive...");
			const metadata = this.includeMetadata ? this.index.getState().getMetadata() : undefined;
			const zipBytes = await buildZipPack(zipEntries, metadata);

			const suffix =
				this.scopeKey === "all"
					? "all"
					: slugifyShortcode(this.scopeKey.replace(/^(folder|tag):/, ""));
			const filename = `meme-pack-${suffix}.zip`;

			const arrayBuf = zipBytes.buffer.slice(
				zipBytes.byteOffset,
				zipBytes.byteOffset + zipBytes.byteLength
			) as ArrayBuffer;
			const blob = new Blob([arrayBuf], { type: "application/zip" });
			const url = URL.createObjectURL(blob);

			const link = this.contentEl.createEl("a", {
				cls: "meme-hidden",
				attr: { href: url, download: filename },
			});
			link.click();
			window.setTimeout(() => {
				URL.revokeObjectURL(url);
				link.remove();
			}, 1000);

			new Notice(`Exported ${zipEntries.length} memes to ${filename}.`);
			this.close();
		} catch (err) {
			new Notice(err instanceof Error ? err.message : "Failed to export meme pack.");
			exportBtn.disabled = false;
		}
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
