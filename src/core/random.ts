/**
 * Pick a random item from an array, or null if the array is empty.
 */
export function pickRandomMeme<T>(
	items: readonly T[],
	randomFn: () => number = Math.random
): T | null {
	if (items.length === 0) {
		return null;
	}
	const idx = Math.floor(randomFn() * items.length);
	const clamped = Math.max(0, Math.min(items.length - 1, idx));
	return items[clamped];
}
