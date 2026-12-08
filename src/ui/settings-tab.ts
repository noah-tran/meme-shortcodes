import {
	App,
	Notice,
	Plugin,
	PluginSettingTab,
	requireApiVersion,
	Setting,
	SettingDefinitionItem,
} from "obsidian";
import { normalizeVaultPath } from "../core/slugify";
import { DEFAULT_SETTINGS, PluginSettings } from "../types";
import { LibraryIndex } from "../vault/library-index";
import { AddMemeModal } from "./add-modal";
import { ExportPackModal } from "./export-modal";

export class MemeSettingsTab extends PluginSettingTab {
	private settings: PluginSettings;
	private index: LibraryIndex;
	private saveSettings: () => Promise<void>;
	private onInlineDisplayChanged?: () => void;
	private customSizeMode: boolean;

	constructor(
		app: App,
		plugin: Plugin,
		settings: PluginSettings,
		index: LibraryIndex,
		saveSettings: () => Promise<void>,
		onInlineDisplayChanged?: () => void
	) {
		super(app, plugin);
		this.settings = settings;
		this.index = index;
		this.saveSettings = saveSettings;
		this.onInlineDisplayChanged = onInlineDisplayChanged;
		this.customSizeMode =
			!this.settings.sizePresets.includes(this.settings.defaultSize) &&
			this.settings.defaultSize !== 0;
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		const sizeOptions: Record<string, string> = {};
		for (const size of this.settings.sizePresets) {
			sizeOptions[String(size)] = `${size}px`;
		}
		sizeOptions["0"] = "Original (no size)";
		sizeOptions["custom"] = "Custom";

		return [
			{
				name: "Library folder",
				desc: "Vault folder containing your meme and emoji images.",
				control: {
					type: "folder",
					key: "libraryFolder",
					defaultValue: DEFAULT_SETTINGS.libraryFolder,
					placeholder: DEFAULT_SETTINGS.libraryFolder,
				},
			},
			{
				name: "Inline trigger",
				desc: "Characters that open the inline shortcode popover (for example : or ;;). Must not contain spaces.",
				control: {
					type: "text",
					key: "trigger",
					defaultValue: DEFAULT_SETTINGS.trigger,
					placeholder: DEFAULT_SETTINGS.trigger,
					validate: (val: string) => {
						if (val.trim().length === 0 || /\s/.test(val)) {
							return "Trigger cannot be empty or contain spaces.";
						}
						return undefined;
					},
				},
			},
			{
				name: "Insert format",
				desc: "Syntax inserted into notes when you pick a meme.",
				control: {
					type: "dropdown",
					key: "insertFormat",
					defaultValue: DEFAULT_SETTINGS.insertFormat,
					options: {
						wikilink: "Wikilink (![[file.ext|size]])",
						markdown: "Standard markdown (![shortcode](path))",
					},
				},
			},
			{
				name: "Display memes inline with text",
				desc: "Render sized image embeds inline with surrounding text, like custom emoji.",
				control: {
					type: "toggle",
					key: "inlineDisplay",
					defaultValue: DEFAULT_SETTINGS.inlineDisplay,
				},
			},
			{
				name: "Default size",
				desc: "Default image width in pixels (set to original to omit size).",
				control: {
					type: "dropdown",
					key: "defaultSizePreset",
					defaultValue: String(DEFAULT_SETTINGS.defaultSize),
					options: sizeOptions,
				},
			},
			{
				name: "Custom size (px)",
				desc: "Width in pixels (1 to 2048).",
				visible: () => this.customSizeMode,
				control: {
					type: "number",
					key: "customSize",
					defaultValue: DEFAULT_SETTINGS.defaultSize,
					placeholder: "64",
					min: 0,
					max: 2048,
					step: 1,
				},
			},
			{
				name: "Recent items limit",
				desc: "Maximum number of recently used memes to remember (5 to 100).",
				control: {
					type: "number",
					key: "recentLimit",
					defaultValue: DEFAULT_SETTINGS.recentLimit,
					placeholder: "30",
					min: 5,
					max: 100,
					step: 1,
				},
			},
			{
				type: "group",
				heading: "Library and hotkeys",
				items: [
					{
						name: "Add or import memes",
						desc: "Add images from files, clipboard, or a .zip pack.",
						render: (setting: Setting) => {
							setting.addButton((btn) => {
								btn.setButtonText("Open add modal")
									.setCta()
									.onClick(() => {
										new AddMemeModal(this.app, this.index, () => this.settings).open();
									});
							});
						},
					},
					{
						name: "Export meme pack",
						desc: "Export your library, favorites, folder, or tag to a portable .zip archive.",
						render: (setting: Setting) => {
							setting.addButton((btn) => {
								btn.setButtonText("Open export modal").onClick(() => {
									new ExportPackModal(this.app, this.index).open();
								});
							});
						},
					},
					{
						name: "Rebuild index",
						desc: `Currently indexed: ${this.index.getEntries().length} items.`,
						render: (setting: Setting) => {
							setting.addButton((btn) => {
								btn.setButtonText("Rebuild").onClick(() => {
									void this.index.rebuildFromVault().then(() => {
										new Notice(`Indexed ${this.index.getEntries().length} memes.`);
										if (requireApiVersion("1.13.0")) {
											this.update();
										}
									});
								});
							});
						},
					},
					{
						name: "Hotkeys",
						desc: "No default hotkeys are assigned. Bind custom hotkeys for Insert meme, Insert last used meme, or any Insert favorite command in Settings -> Hotkeys.",
					},
				],
			},
		];
	}

	getControlValue(key: string): unknown {
		switch (key) {
			case "libraryFolder":
				return this.settings.libraryFolder;
			case "trigger":
				return this.settings.trigger;
			case "insertFormat":
				return this.settings.insertFormat;
			case "inlineDisplay":
				return this.settings.inlineDisplay;
			case "defaultSizePreset":
				return this.customSizeMode ? "custom" : String(this.settings.defaultSize);
			case "customSize":
				return this.settings.defaultSize;
			case "recentLimit":
				return this.settings.recentLimit;
			default:
				return undefined;
		}
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		switch (key) {
			case "libraryFolder": {
				const raw = typeof value === "string" ? value : "";
				const normalized = normalizeVaultPath(raw) || DEFAULT_SETTINGS.libraryFolder;
				this.settings.libraryFolder = normalized;
				await this.saveSettings();
				await this.index.rebuildFromVault();
				if (requireApiVersion("1.13.0")) {
					this.update();
				}
				break;
			}
			case "trigger": {
				const str = typeof value === "string" ? value : "";
				if (str.trim().length > 0 && !/\s/.test(str)) {
					this.settings.trigger = str;
					await this.saveSettings();
				}
				break;
			}
			case "insertFormat": {
				this.settings.insertFormat = value === "markdown" ? "markdown" : "wikilink";
				await this.saveSettings();
				break;
			}
			case "inlineDisplay": {
				this.settings.inlineDisplay = Boolean(value);
				await this.saveSettings();
				this.onInlineDisplayChanged?.();
				break;
			}
			case "defaultSizePreset": {
				const str = typeof value === "string" ? value : "";
				if (str === "custom") {
					this.customSizeMode = true;
					if (requireApiVersion("1.13.0")) {
						this.update();
					}
					break;
				}
				this.customSizeMode = false;
				const parsed = Number(str);
				if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 2048) {
					this.settings.defaultSize = Math.round(parsed);
					await this.saveSettings();
				}
				if (requireApiVersion("1.13.0")) {
					this.update();
				}
				break;
			}
			case "customSize": {
				const parsed = Number(value);
				if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 2048) {
					this.settings.defaultSize = Math.round(parsed);
					await this.saveSettings();
				}
				break;
			}
			case "recentLimit": {
				const parsed = Number(value);
				if (Number.isFinite(parsed) && parsed >= 5 && parsed <= 100) {
					this.settings.recentLimit = Math.round(parsed);
					this.settings.recentPaths = this.settings.recentPaths.slice(
						0,
						this.settings.recentLimit
					);
					await this.saveSettings();
				}
				break;
			}
		}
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

		new Setting(containerEl)
			.setName("Display memes inline with text")
			.setDesc("Render sized image embeds inline with surrounding text, like custom emoji.")
			.addToggle((toggle) => {
				toggle.setValue(this.settings.inlineDisplay).onChange((val) => {
					this.settings.inlineDisplay = val;
					void this.saveSettings().then(() => {
						this.onInlineDisplayChanged?.();
					});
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
			.setName("Export meme pack")
			.setDesc("Export your library, favorites, folder, or tag to a portable .zip archive.")
			.addButton((btn) => {
				btn.setButtonText("Open export modal").onClick(() => {
					new ExportPackModal(this.app, this.index).open();
				});
			});

		const rebuildSetting = new Setting(containerEl)
			.setName("Rebuild index")
			.setDesc(`Currently indexed: ${this.index.getEntries().length} items.`);
		rebuildSetting.addButton((btn) => {
			btn.setButtonText("Rebuild").onClick(() => {
				void this.index.rebuildFromVault().then(() => {
					const count = this.index.getEntries().length;
					rebuildSetting.setDesc(`Currently indexed: ${count} items.`);
					new Notice(`Indexed ${count} memes.`);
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
