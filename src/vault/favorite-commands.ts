import { Editor, Plugin } from "obsidian";
import { LibraryIndexState } from "../core/index-state";
import { MemeEntry } from "../types";

export class FavoriteCommandManager {
	private plugin: Plugin;
	private onInsertEntry: (entry: MemeEntry, editor: Editor) => void;
	private registered = new Map<string, string>(); // relativePath -> commandId

	constructor(
		plugin: Plugin,
		onInsertEntry: (entry: MemeEntry, editor: Editor) => void
	) {
		this.plugin = plugin;
		this.onInsertEntry = onInsertEntry;
	}

	reconcile(state: LibraryIndexState): void {
		const diff = state.diffFavoriteCommands(this.registered);

		for (const relPath of diff.toRemove) {
			const cmdId = this.registered.get(relPath);
			if (cmdId) {
				this.plugin.removeCommand(cmdId);
				this.registered.delete(relPath);
			}
		}

		for (const item of diff.toAdd) {
			const relPath = item.relativePath;
			this.plugin.addCommand({
				id: item.commandId,
				name: `Insert favorite: ${item.shortcode}`,
				editorCallback: (editor: Editor) => {
					const entry = state.getByRelativePath(relPath);
					if (entry) {
						this.onInsertEntry(entry, editor);
					}
				},
			});
			this.registered.set(relPath, item.commandId);
		}
	}

	dispose(): void {
		for (const cmdId of this.registered.values()) {
			this.plugin.removeCommand(cmdId);
		}
		this.registered.clear();
	}
}
