import { App, Modal } from "obsidian";

export class ConfirmDeleteModal extends Modal {
	private filename: string;
	private onConfirm: () => Promise<void>;

	constructor(app: App, filename: string, onConfirm: () => Promise<void>) {
		super(app);
		this.filename = filename;
		this.onConfirm = onConfirm;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass("meme-confirm-modal");

		contentEl.createEl("h2", { text: "Delete meme" });
		contentEl.createEl("p", {
			text: `Move "${this.filename}" to trash?`,
		});

		const actions = contentEl.createDiv({ cls: "meme-modal-actions" });

		const cancelBtn = actions.createEl("button", { text: "Cancel" });
		cancelBtn.addEventListener("click", () => this.close());

		const deleteBtn = actions.createEl("button", {
			text: "Delete meme",
			cls: "mod-warning",
		});
		deleteBtn.addEventListener("click", () => {
			deleteBtn.disabled = true;
			void this.onConfirm().finally(() => this.close());
		});
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
