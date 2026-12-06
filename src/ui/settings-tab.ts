import { App, Notice, Plugin, PluginSettingTab, Setting } from "obsidian";
import { normalizeVaultPath } from "../core/slugify";
import { DEFAULT_SETTINGS, InsertFormat, PluginSettings } from "../types";
import { LibraryIndex } from "../vault/library-index";
import { AddMemeModal } from "./add-modal";

export class MemeSettingsTab extends PluginSettingTab {
	private settings: PluginSettings;
	private index: LibraryIndex;
	private saveSettings: () => Promise<void>;

	constructor(
		app: App,
		plugin: Plugin,
		settings: PluginSettings,
		index: LibraryIndex,
		saveSettings: () => Promise<void>
	) {
		super(app, plugin);
		this.settings = settings;
		this.index = index;
		this.saveSettings = saveSettings;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl)
			.setName("Library folder")
			.setDesc("Vault folder containing your meme and emoji images.")
			.addText((text) => {
				text
					.setPlaceholder(DEFAULT_SETTINGS.libraryFolder)
					.setValue(this.settings.libraryFolder)
					.onChange((val) => {
						const normalized = normalizeVaultPath(val) || DEFAULT_SETTINGS.libraryFolder;
						this.settings.libraryFolder = normalized;
						void this.saveSettings().then(() => this.index.rebuildFromVault());
					});
			});

		new Setting(containerEl)
			.setName("Inline trigger")
			.setDesc("Characters that open the inline shortcode popover (for example : or ;;). Must not contain spaces.")
			.addText((text) => {
				text
					.setPlaceholder(DEFAULT_SETTINGS.trigger)
					.setValue(this.settings.trigger)
					.onChange((val) => {
						if (val.trim().length === 0 || /\s/.test(val)) {
							return;
						}
						this.settings.trigger = val;
						void this.saveSettings();
					});
			});

		new Setting(containerEl)
			.setName("Insert format")
			.setDesc("Syntax inserted into notes when you pick a meme.")
			.addDropdown((dd) => {
				dd.addOption("wikilink", "Wikilink (![[file.ext|size]])")
					.addOption("markdown", "Standard markdown (![shortcode](path))")
					.setValue(this.settings.insertFormat)
					.onChange((val) => {
						this.settings.insertFormat = val === "markdown" ? "markdown" : "wikilink";
						void this.saveSettings();
					});
			});

		const presets = this.settings.sizePresets;
		const isPreset = presets.includes(this.settings.defaultSize) || this.settings.defaultSize === 0;

		let customSettingEl: Setting | null = null;
		const updateCustomVisibility = (show: boolean) => {
			if (customSettingEl) {
				customSettingEl.settingEl.toggleClass("meme-hidden", !show);
			}
		};

		new Setting(containerEl)
			.setName("Default size")
			.setDesc("Default image width in pixels (set to original to omit size).")
			.addDropdown((dd) => {
				for (const size of presets) {
					dd.addOption(String(size), `${size}px`);
				}
				dd.addOption("0", "Original (no size)");
				dd.addOption("custom", "Custom");
				dd.setValue(isPreset ? String(this.settings.defaultSize) : "custom");
				dd.onChange((val) => {
					if (val === "custom") {
						updateCustomVisibility(true);
						return;
					}
					updateCustomVisibility(false);
					this.settings.defaultSize = Number(val);
					void this.saveSettings();
				});
			});

		customSettingEl = new Setting(containerEl)
			.setName("Custom size (px)")
			.setDesc("Width in pixels (1 to 2048).")
			.addText((text) => {
				text
					.setPlaceholder("64")
					.setValue(String(this.settings.defaultSize))
					.onChange((val) => {
						const parsed = Number(val);
						if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 2048) {
							this.settings.defaultSize = Math.round(parsed);
							void this.saveSettings();
						}
					});
			});
		updateCustomVisibility(!isPreset);

		new Setting(containerEl)
			.setName("Recent items limit")
			.setDesc("Maximum number of recently used memes to remember (5 to 100).")
			.addText((text) => {
				text
					.setPlaceholder("30")
					.setValue(String(this.settings.recentLimit))
					.onChange((val) => {
						const parsed = Number(val);
						if (Number.isFinite(parsed) && parsed >= 5 && parsed <= 100) {
							this.settings.recentLimit = Math.round(parsed);
							this.settings.recentPaths = this.settings.recentPaths.slice(
								0,
								this.settings.recentLimit
							);
							void this.saveSettings();
						}
					});
			});

		new Setting(containerEl).setName("Library and hotkeys").setHeading();

		new Setting(containerEl)
			.setName("Add or import memes")
			.setDesc("Add images from files, clipboard, or a .zip pack.")
			.addButton((btn) => {
				btn.setButtonText("Open add modal").setCta().onClick(() => {
					new AddMemeModal(this.app, this.index, () => this.settings).open();
				});
			});

		new Setting(containerEl)
			.setName("Rebuild index")
			.setDesc(`Currently indexed: ${this.index.getEntries().length} items.`)
			.addButton((btn) => {
				btn.setButtonText("Rebuild").onClick(() => {
					void this.index.rebuildFromVault().then(() => {
						new Notice(`Indexed ${this.index.getEntries().length} memes.`);
						this.display();
					});
				});
			});

		new Setting(containerEl)
			.setName("Hotkeys")
			.setDesc(
				"No default hotkeys are assigned. Bind custom hotkeys for Insert meme, Insert last used meme, or any Insert favorite command in Settings -> Hotkeys."
			);
	}
}
