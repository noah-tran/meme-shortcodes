import { normalizeVaultPath } from "./core/slugify";
import { DEFAULT_SETTINGS, InsertFormat, PluginSettings } from "./types";

export { DEFAULT_SETTINGS };

export function normalizeSettings(raw: Partial<PluginSettings> | null | undefined): PluginSettings {
	const merged = { ...DEFAULT_SETTINGS, ...(raw ?? {}) };

	const libraryFolder = normalizeVaultPath(String(merged.libraryFolder ?? "")) || DEFAULT_SETTINGS.libraryFolder;
	const rawTrigger = String(merged.trigger ?? "");
	const trigger = rawTrigger.trim().length > 0 && !/\s/.test(rawTrigger) ? rawTrigger : DEFAULT_SETTINGS.trigger;

	const defaultSizeNum = Number(merged.defaultSize);
	const defaultSize =
		Number.isFinite(defaultSizeNum) && defaultSizeNum >= 0 && defaultSizeNum <= 2048
			? Math.round(defaultSizeNum)
			: DEFAULT_SETTINGS.defaultSize;

	const insertFormat: InsertFormat =
		merged.insertFormat === "markdown" ? "markdown" : "wikilink";

	const recentLimitNum = Number(merged.recentLimit);
	const recentLimit =
		Number.isFinite(recentLimitNum) && recentLimitNum >= 5 && recentLimitNum <= 100
			? Math.round(recentLimitNum)
			: DEFAULT_SETTINGS.recentLimit;

	const recentPaths = Array.isArray(merged.recentPaths)
		? merged.recentPaths
				.filter((p): p is string => typeof p === "string" && p.length > 0)
				.slice(0, recentLimit)
		: [];

	const sizePresets = Array.isArray(merged.sizePresets) && merged.sizePresets.length > 0
		? merged.sizePresets.filter((n): n is number => typeof n === "number" && Number.isFinite(n) && n > 0)
		: [...DEFAULT_SETTINGS.sizePresets];

	const usageCounts: Record<string, number> = {};
	if (merged.usageCounts && typeof merged.usageCounts === "object") {
		for (const [k, v] of Object.entries(merged.usageCounts)) {
			if (typeof k === "string" && k.length > 0 && typeof v === "number" && Number.isFinite(v) && v > 0) {
				usageCounts[k] = Math.round(v);
			}
		}
	}

	return {
		libraryFolder,
		trigger,
		defaultSize,
		sizePresets,
		insertFormat,
		inlineDisplay: Boolean(merged.inlineDisplay),
		recentLimit,
		recentPaths,
		usageCounts,
	};
}
