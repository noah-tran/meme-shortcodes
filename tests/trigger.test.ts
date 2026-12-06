import { describe, expect, it } from "vitest";
import { isExcludedMarkdownContext, parseTriggerContext } from "../src/core/trigger";

describe("parseTriggerContext", () => {
	it("triggers at start of line or after whitespace with 2+ chars", () => {
		expect(parseTriggerContext(":do", ":")).toEqual({
			kind: "suggest",
			startCh: 0,
			endCh: 3,
			query: "do",
		});
		expect(parseTriggerContext("hello :doge", ":")).toEqual({
			kind: "suggest",
			startCh: 6,
			endCh: 11,
			query: "doge",
		});
		expect(parseTriggerContext("\t:cat", ":")).toEqual({
			kind: "suggest",
			startCh: 1,
			endCh: 5,
			query: "cat",
		});
	});

	it("detects closing-trigger exact match syntax", () => {
		expect(parseTriggerContext(":doge:", ":")).toEqual({
			kind: "exact-close",
			startCh: 0,
			endCh: 6,
			query: "doge",
		});
		expect(parseTriggerContext("look :doge:", ":")).toEqual({
			kind: "exact-close",
			startCh: 5,
			endCh: 11,
			query: "doge",
		});
	});

	it("supports custom triggers such as ;;", () => {
		expect(parseTriggerContext(";;doge", ";;")).toEqual({
			kind: "suggest",
			startCh: 0,
			endCh: 6,
			query: "doge",
		});
		expect(parseTriggerContext("hi ;;doge;;", ";;")).toEqual({
			kind: "exact-close",
			startCh: 3,
			endCh: 11,
			query: "doge",
		});
	});

	it("ignores times, URLs, prose labels, short queries, and repeated triggers", () => {
		expect(parseTriggerContext("10:30", ":")).toBeNull();
		expect(parseTriggerContext("Meeting at 10:30pm", ":")).toBeNull();
		expect(parseTriggerContext("https:", ":")).toBeNull();
		expect(parseTriggerContext("https://example.com", ":")).toBeNull();
		expect(parseTriggerContext("Label: text", ":")).toBeNull();
		expect(parseTriggerContext("Label:text", ":")).toBeNull();
		expect(parseTriggerContext(":a", ":")).toBeNull();
		expect(parseTriggerContext(":", ":")).toBeNull();
		expect(parseTriggerContext("::", ":")).toBeNull();
		expect(parseTriggerContext(":::", ":")).toBeNull();
	});

	it("returns null when inside excluded markdown context", () => {
		expect(parseTriggerContext(":doge", ":", true)).toBeNull();
	});
});

describe("isExcludedMarkdownContext", () => {
	it("excludes YAML frontmatter, fenced code blocks, and inline code spans", () => {
		const doc = [
			"---",
			"title: :doge",
			"---",
			"normal :doge",
			"```ts",
			"const x = ':doge';",
			"```",
			"inline `:doge` and outside :doge",
		];

		expect(isExcludedMarkdownContext(doc, 1, 12)).toBe(true);
		expect(isExcludedMarkdownContext(doc, 3, 12)).toBe(false);
		expect(isExcludedMarkdownContext(doc, 5, 16)).toBe(true);
		expect(isExcludedMarkdownContext(doc, 7, 12)).toBe(true);
		expect(isExcludedMarkdownContext(doc, 7, 32)).toBe(false);
	});
});
