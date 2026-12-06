import { slugifyFilename } from "./slugify";

export interface ConflictInputItem {
	relativePath: string;
	filename: string;
}

export interface ResolvedShortcodeItem<T extends ConflictInputItem> {
	item: T;
	baseSlug: string;
	shortcode: string;
	hasConflict: boolean;
}

/**
 * Deterministically resolve unique shortcodes across all library items.
 * Pass 1 reserves natural base slugs for the first sorted item with each slug,
 * so naturally named files like `doge-2.png` keep `doge-2`.
 * Pass 2 assigns `-2`, `-3`, ... to colliding items, skipping any already used slug.
 */
export function resolveShortcodeConflicts<T extends ConflictInputItem>(
	items: readonly T[]
): Array<ResolvedShortcodeItem<T>> {
	const sorted = [...items].sort((a, b) => {
		const aLower = a.relativePath.toLowerCase();
		const bLower = b.relativePath.toLowerCase();
		if (aLower < bLower) return -1;
		if (aLower > bLower) return 1;
		if (a.relativePath < b.relativePath) return -1;
		if (a.relativePath > b.relativePath) return 1;
		return 0;
	});

	const used = new Set<string>();
	const results: Array<ResolvedShortcodeItem<T> | null> = new Array(sorted.length).fill(null);
	const deferredIndices: number[] = [];

	// Pass 1: reserve natural slugs where available.
	for (let i = 0; i < sorted.length; i++) {
		const item = sorted[i];
		const baseSlug = slugifyFilename(item.filename);
		if (!used.has(baseSlug)) {
			used.add(baseSlug);
			results[i] = {
				item,
				baseSlug,
				shortcode: baseSlug,
				hasConflict: false,
			};
		} else {
			deferredIndices.push(i);
		}
	}

	// Pass 2: assign deterministic suffixes for collisions.
	for (const i of deferredIndices) {
		const item = sorted[i];
		const baseSlug = slugifyFilename(item.filename);
		let suffix = 2;
		let candidate = `${baseSlug}-${suffix}`;
		while (used.has(candidate)) {
			suffix += 1;
			candidate = `${baseSlug}-${suffix}`;
		}
		used.add(candidate);
		results[i] = {
			item,
			baseSlug,
			shortcode: candidate,
			hasConflict: true,
		};
	}

	return results as Array<ResolvedShortcodeItem<T>>;
}
