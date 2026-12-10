/**
 * Unit tests for the markdown text renderer.
 * @module tests/unit/markdownText.test
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import {
	generateTableRow,
	parseMarkdown,
	deIndentListCodeBlock,
	createTerminalRenderer,
	getParseCacheStats,
	MarkdownTextInner,
} from "../../src/tui/markdownText.js";
import { formatClarifyPrompt } from "../../src/shared/clarifyPrompt.js";

// Helper: strip ANSI escape codes for comparison
function stripAnsi(str) {
	const ESCAPE = "\u001b";
	const BELL = "\u0007";
	return str
		.replace(new RegExp(ESCAPE + "\\[\\d;]*m", "g"), "")
		.replace(new RegExp(ESCAPE + "\\]8;;[^" + BELL + "]*" + BELL, "g"), "");
}

describe("generateTableRow - table cell parsing", () => {
	it("parses a single row with two cells", () => {
		const row = "*|*|*|Name^*||*^Age^*||*^*|*|*|";
		const result = generateTableRow(row);
		assert.deepStrictEqual(result, [["Name", "Age"]]);
	});

	it("parses a single row with three cells", () => {
		const row = "*|*|*|Name^*||*^Age^*||*^City^*||*^*|*|*|";
		const result = generateTableRow(row);
		assert.deepStrictEqual(result, [["Name", "Age", "City"]]);
	});

	it("parses multiple rows", () => {
		const text = "*|*|*|Name^*||*^Age^*||*^*|*|*|\n*|*|*|Alice^*||*^30^*||*^*|*|*|";
		const result = generateTableRow(text);
		assert.deepStrictEqual(result, [
			["Name", "Age"],
			["Alice", "30"],
		]);
	});

	it("returns empty array for empty string", () => {
		assert.deepStrictEqual(generateTableRow(""), []);
	});

	it("returns empty array for null", () => {
		assert.deepStrictEqual(generateTableRow(null), []);
	});

	it("skips empty lines", () => {
		const text = "*|*|*|Name^*||*^*|*|*|\n\n*|*|*|Alice^*||*^*|*|*|";
		const result = generateTableRow(text);
		assert.deepStrictEqual(result, [["Name"], ["Alice"]]);
	});

	it("applies escape function to cell content", () => {
		const row = "*|*|*|Name^*||*^Age^*||*^*|*|*|";
		const escape = (t) => t.replace("Name", "ESCAPED");
		const result = generateTableRow(row, escape);
		assert.deepStrictEqual(result, [["ESCAPED", "Age"]]);
	});

	it("handles cells with special characters", () => {
		const row = "*|*|*|Hello, World!^*||*^100%^*||*^*|*|*|";
		const result = generateTableRow(row);
		assert.deepStrictEqual(result, [["Hello, World!", "100%"]]);
	});

	it("handles cells with pipe characters in content", () => {
		const row = "*|*|*|a|b^*||*^c^*||*^*|*|*|";
		const result = generateTableRow(row);
		assert.deepStrictEqual(result, [["a|b", "c"]]);
	});

	it("handles empty cells", () => {
		const row = "*|*|*|^*||*^Value^*||*^*|*|*|";
		const result = generateTableRow(row);
		assert.deepStrictEqual(result, [["", "Value"]]);
	});

	it("handles single cell row", () => {
		const row = "*|*|*|Only^*||*^*|*|*|";
		const result = generateTableRow(row);
		assert.deepStrictEqual(result, [["Only"]]);
	});

	it("handles four cells", () => {
		const row = "*|*|*|A^*||*^B^*||*^C^*||*^D^*||*^*|*|*|";
		const result = generateTableRow(row);
		assert.deepStrictEqual(result, [["A", "B", "C", "D"]]);
	});
});

describe("parseMarkdown - table rendering", () => {
	it("renders a simple table", () => {
		const markdown = "| Name | Age |\n|------|-----|\n| Alice | 30 |";
		const result = parseMarkdown(markdown);
		assert.ok(typeof result === "string");
		assert.ok(result.length > 0);
		assert.ok(result.includes("Name") || result.includes("Alice"));
	});

	it("renders a table with three columns", () => {
		const markdown = "| Name | Age | City |\n|------|-----|------|\n| Alice | 30 | Ottawa |";
		const result = parseMarkdown(markdown);
		assert.ok(typeof result === "string");
		assert.ok(result.includes("Name"));
		assert.ok(result.includes("Alice"));
		assert.ok(result.includes("Ottawa"));
	});

	it("renders a table with multiple rows", () => {
		const markdown = "| Name | Age |\n|------|-----|\n| Alice | 30 |\n| Bob | 25 |\n| Carol | 35 |";
		const result = parseMarkdown(markdown);
		assert.ok(result.includes("Alice"));
		assert.ok(result.includes("Bob"));
		assert.ok(result.includes("Carol"));
	});

	it("renders a table with special characters", () => {
		const markdown = "| Item | Value |\n|------|-------|\n| Score | 100% |\n| Note | Good! |";
		const result = parseMarkdown(markdown);
		assert.ok(result.includes("100%"));
		assert.ok(result.includes("Good!"));
	});

	it("renders a table with empty cells", () => {
		const markdown = "| Name | Age |\n|------|-----|\n| | 30 |";
		const result = parseMarkdown(markdown);
		assert.ok(typeof result === "string");
		assert.ok(result.length > 0);
	});

	it("renders a table followed by text", () => {
		const markdown = "| Name | Age |\n|------|-----|\n| Alice | 30 |\n\nSome text after.";
		const result = parseMarkdown(markdown);
		assert.ok(result.includes("Alice"));
		assert.ok(result.includes("Some text after"));
	});

	it("renders a table with code in cells", () => {
		const markdown = "| Func | Desc |\n|------|------|\n| `foo()` | Does stuff |";
		const result = parseMarkdown(markdown);
		assert.ok(result.includes("foo()"));
		assert.ok(result.includes("Does stuff"));
	});
});

describe("generateTableRow - edge cases", () => {
	it("handles whitespace in cell content", () => {
		const row = "*|*|*|Hello World^*||*^Foo Bar^*||*^*|*|*|";
		const result = generateTableRow(row);
		assert.deepStrictEqual(result, [["Hello World", "Foo Bar"]]);
	});

	it("handles numeric cell content", () => {
		const row = "*|*|*|123^*||*^456^*||*^*|*|*|";
		const result = generateTableRow(row);
		assert.deepStrictEqual(result, [["123", "456"]]);
	});

	it("handles mixed content types", () => {
		const row = "*|*|*|Text^*||*^123^*||*^True^*||*^*|*|*|";
		const result = generateTableRow(row);
		assert.deepStrictEqual(result, [["Text", "123", "True"]]);
	});

	it("preserves content with asterisks", () => {
		const row = "*|*|*|**bold**^*||*^*italic*^*||*^*|*|*|";
		const result = generateTableRow(row);
		assert.deepStrictEqual(result, [["**bold**", "*italic*"]]);
	});

	it("handles very long cell content", () => {
		const long = "a".repeat(100);
		const row = `*|*|*|${long}^*||*^short^*||*^*|*|*|`;
		const result = generateTableRow(row);
		assert.strictEqual(result[0][0].length, 100);
		assert.strictEqual(result[0][1], "short");
	});
});

describe("parseMarkdown - heading rendering", () => {
	it("renders h1 with prefix", () => {
		const result = parseMarkdown("# Hello");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("Hello"));
		assert.ok(stripped.startsWith("# "));
	});

	it("renders h2 with prefix", () => {
		const result = parseMarkdown("## World");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("World"));
		assert.ok(stripped.startsWith("## "));
	});

	it("renders h3 with prefix", () => {
		const result = parseMarkdown("### Deep");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("Deep"));
		assert.ok(stripped.startsWith("### "));
	});

	it("renders nested headings", () => {
		const result = parseMarkdown("# Title\n\n## Subtitle");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("Title"));
		assert.ok(stripped.includes("Subtitle"));
		assert.ok(stripped.startsWith("# Title"));
	});
});

describe("parseMarkdown - bold and italic", () => {
	it("renders bold text", () => {
		const result = parseMarkdown("**bold**");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("bold"));
	});

	it("renders italic text", () => {
		const result = parseMarkdown("*italic*");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("italic"));
	});

	it("renders bold and italic together", () => {
		const result = parseMarkdown("***bold italic***");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("bold italic"));
	});

	it("renders bold in paragraph", () => {
		const result = parseMarkdown("This is **bold** text");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("This is"));
		assert.ok(stripped.includes("bold"));
		assert.ok(stripped.includes("text"));
	});
});

describe("parseMarkdown - inline code", () => {
	it("renders inline code", () => {
		const result = parseMarkdown("Use `foo()` here");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("foo()"));
		assert.ok(stripped.includes("Use"));
		assert.ok(stripped.includes("here"));
	});

	it("renders inline code with special chars", () => {
		const result = parseMarkdown("Call `a.b.c()`");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("a.b.c()"));
	});
});

describe("parseMarkdown - code blocks", () => {
	it("renders fenced code block", () => {
		const result = parseMarkdown("```js\nconsole.log('hi');\n```");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("console.log"));
		assert.ok(stripped.includes("hi"));
	});

	it("renders code block without language", () => {
		const result = parseMarkdown("```\nplain code\n```");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("plain code"));
	});

	it("renders code block with different language", () => {
		const result = parseMarkdown("```python\nprint('hello')\n```");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("print"));
		assert.ok(stripped.includes("hello"));
	});
});

describe("parseMarkdown - blockquotes", () => {
	it("renders a blockquote", () => {
		const result = parseMarkdown("> This is a quote");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("This is a quote"));
	});

	it("renders nested blockquotes", () => {
		const result = parseMarkdown(">> Nested quote");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("Nested quote"));
	});

	it("renders multi-line blockquote", () => {
		const result = parseMarkdown("> Line one\n> Line two");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("Line one"));
		assert.ok(stripped.includes("Line two"));
	});
});

describe("parseMarkdown - unordered lists", () => {
	it("renders a simple unordered list", () => {
		const result = parseMarkdown("- item one\n- item two\n- item three");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("item one"));
		assert.ok(stripped.includes("item two"));
		assert.ok(stripped.includes("item three"));
	});

	it("renders unordered list with asterisk bullets", () => {
		const result = parseMarkdown("* alpha\n* beta\n* gamma");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("alpha"));
		assert.ok(stripped.includes("beta"));
		assert.ok(stripped.includes("gamma"));
	});

	it("renders unordered list with plus bullets", () => {
		const result = parseMarkdown("+ one\n+ two");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("one"));
		assert.ok(stripped.includes("two"));
	});

	it("renders list with bold items", () => {
		const result = parseMarkdown("- **bold** item\n- normal item");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("bold"));
		assert.ok(stripped.includes("normal"));
	});

	it("strips inline formatting markers inside list items", () => {
		const result = parseMarkdown("* **bold text** here");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("bold text"));
		assert.ok(stripped.includes("here"));
		assert.ok(!stripped.includes("**"));
	});

	it("strips italic markers inside list items", () => {
		const result = parseMarkdown("* *italic text* here");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("italic text"));
		assert.ok(!stripped.includes("*italic text*"));
	});

	it("strips inline code markers inside list items", () => {
		const result = parseMarkdown("* item with `code`");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("code"));
		assert.ok(!stripped.includes("`code`"));
	});

	it("strips mixed inline formatting inside list items", () => {
		const result = parseMarkdown("* **bold** and *italic*");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("bold"));
		assert.ok(stripped.includes("italic"));
		assert.ok(!stripped.includes("**bold**"));
		assert.ok(!stripped.includes("*italic*"));
	});
});

describe("parseMarkdown - ordered lists", () => {
	it("renders an ordered list", () => {
		const result = parseMarkdown("1. first\n2. second\n3. third");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("first"));
		assert.ok(stripped.includes("second"));
		assert.ok(stripped.includes("third"));
	});

	it("renders ordered list with gaps", () => {
		const result = parseMarkdown("1. one\n5. five\n10. ten");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("one"));
		assert.ok(stripped.includes("five"));
		assert.ok(stripped.includes("ten"));
	});

	it("numbers ordered list items instead of using bullets", () => {
		const lines = stripAnsi(parseMarkdown("Steps:\n\n1. first\n2. second\n3. third"))
			.split("\n")
			.map((line) => line.trim())
			.filter(Boolean);
		assert.deepStrictEqual(lines, ["Steps:", "1. first", "2. second", "3. third"]);
	});

	it("numbers items sequentially from the list's starting number", () => {
		const lines = stripAnsi(parseMarkdown("Steps:\n\n3. three\n9. nine"))
			.split("\n")
			.map((line) => line.trim())
			.filter(Boolean);
		assert.deepStrictEqual(lines, ["Steps:", "3. three", "4. nine"]);
	});

	it("numbers a list past nine items", () => {
		const md = "Steps:\n\n" + Array.from({ length: 11 }, (_, i) => `${i + 1}. item`).join("\n");
		const text = stripAnsi(parseMarkdown(md));
		assert.ok(text.includes("9. item"));
		assert.ok(text.includes("10. item"));
		assert.ok(text.includes("11. item"));
	});

	it("does not alter numbers that are part of an item's text", () => {
		const text = stripAnsi(parseMarkdown("Notes:\n\n1. version 2.0 released\n2. second"));
		assert.ok(text.includes("1. version 2.0 released"));
		assert.ok(text.includes("2. second"));
	});

	it("keeps bullets for unordered lists", () => {
		const text = stripAnsi(parseMarkdown("Items:\n\n- a\n- b"));
		assert.ok(text.includes("* a"));
		assert.ok(text.includes("* b"));
		assert.strictEqual(/\d\./.test(text), false);
	});

	it("numbers an ordered list nested in an unordered one", () => {
		const text = stripAnsi(parseMarkdown("Items:\n\n- a\n  1. x\n  2. y\n- b"));
		assert.ok(text.includes("* a"));
		assert.ok(text.includes("1. x"));
		assert.ok(text.includes("2. y"));
	});

	it("keeps bullets for an unordered list nested in an ordered one", () => {
		const text = stripAnsi(parseMarkdown("Items:\n\n1. a\n   - x\n2. b"));
		assert.ok(text.includes("1. a"));
		assert.ok(text.includes("* x"));
		assert.ok(text.includes("2. b"));
	});

	it("renders a clarify prompt's options as a numbered list", () => {
		const text = stripAnsi(parseMarkdown(formatClarifyPrompt("Which?", ["Python", "Go"])));
		assert.ok(text.includes("1. Python"));
		assert.ok(text.includes("2. Go"));
		assert.strictEqual(text.includes("* Python"), false);
	});
});

describe("parseMarkdown - links", () => {
	it("renders inline link", () => {
		const result = parseMarkdown("Check [GitHub](https://github.com)");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("GitHub"));
	});

	it("renders bare URL", () => {
		const result = parseMarkdown("Visit https://example.com");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("https://example.com"));
	});

	it("renders link with title", () => {
		const result = parseMarkdown('[Link](https://example.com "Title")');
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("Link"));
	});
});

describe("parseMarkdown - horizontal rule", () => {
	it("renders a horizontal rule", () => {
		const result = parseMarkdown("---");
		assert.ok(typeof result === "string");
	});

	it("renders horizontal rule with asterisks", () => {
		const result = parseMarkdown("***");
		assert.ok(typeof result === "string");
	});
});

describe("parseMarkdown - strikethrough", () => {
	it("renders strikethrough text", () => {
		const result = parseMarkdown("~~deleted~~");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("deleted"));
	});
});

describe("parseMarkdown - mixed content", () => {
	it("renders a complex document with multiple elements", () => {
		const result = parseMarkdown(
			"# Title\n\nParagraph with **bold** and *italic*.\n\n- List item\n- Another item\n\n> A quote",
		);
		assert.ok(typeof result === "string");
		assert.ok(result.length > 0);
	});
});

describe("parseMarkdown - images", () => {
	it("renders an image", () => {
		const result = parseMarkdown("![alt text](https://example.com/image.png)");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("alt text"));
		assert.ok(stripped.includes("image.png"));
	});

	it("renders an image with title", () => {
		const result = parseMarkdown('![alt](https://example.com/img.png "Title")');
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("alt"));
		assert.ok(stripped.includes("Title"));
	});
});

describe("parseMarkdown - task lists", () => {
	it("renders a task list with checked item", () => {
		const result = parseMarkdown("- [x] done\n- [ ] todo");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("done"));
		assert.ok(stripped.includes("todo"));
	});

	it("renders an unchecked checkbox exactly once (no duplication)", () => {
		const result = parseMarkdown("* [ ] Text...");
		const stripped = stripAnsi(result);
		assert.strictEqual((stripped.match(/\[ \]/g) || []).length, 1);
		assert.ok(stripped.includes("Text..."));
	});

	it("renders a checked checkbox exactly once (no duplication)", () => {
		const result = parseMarkdown("* [x] Done...");
		const stripped = stripAnsi(result);
		assert.strictEqual((stripped.match(/\[X\]/g) || []).length, 1);
		assert.ok(stripped.includes("Done..."));
	});

	it("renders multiple task items each with a single checkbox", () => {
		const result = parseMarkdown("* [ ] Item one\n* [x] Item two");
		const stripped = stripAnsi(result);
		assert.strictEqual((stripped.match(/\[ \]/g) || []).length, 1);
		assert.strictEqual((stripped.match(/\[X\]/g) || []).length, 1);
	});
});

describe("parseMarkdown - inline HTML", () => {
	it("renders inline HTML", () => {
		const result = parseMarkdown("Some <b>bold</b> HTML");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("Some"));
	});
});

describe("parseMarkdown - line breaks", () => {
	it("renders hard line break", () => {
		const result = parseMarkdown("Line 1\nLine 2");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("Line 1"));
		assert.ok(stripped.includes("Line 2"));
	});
});

describe("createTerminalRenderer", () => {
	it("creates a renderer with default options", () => {
		const renderer = createTerminalRenderer();
		assert.ok(renderer);
		assert.strictEqual(renderer.tab, "    ");
	});

	it("creates a renderer with custom options", () => {
		const renderer = createTerminalRenderer({ width: 60, tab: 2 });
		assert.ok(renderer);
		assert.strictEqual(renderer.o.width, 60);
		assert.strictEqual(renderer.tab, "  ");
	});
});

describe("getParseCacheStats", () => {
	it("returns cache statistics", () => {
		const stats = getParseCacheStats();
		assert.ok(typeof stats.size === "number");
		assert.ok(typeof stats.hitRate === "number");
		assert.ok(stats.hitRate >= 0 && stats.hitRate <= 1);
	});
});

describe("MarkdownTextInner", () => {
	it("returns null for null content", () => {
		const result = MarkdownTextInner({ content: null });
		assert.strictEqual(result, null);
	});

	it("returns null for undefined content", () => {
		const result = MarkdownTextInner({ content: undefined });
		assert.strictEqual(result, null);
	});

	it("returns null for empty content", () => {
		const result = MarkdownTextInner({ content: "" });
		assert.strictEqual(result, null);
	});

	it("renders markdown content", () => {
		const result = MarkdownTextInner({ content: "Hello **world**" });
		assert.ok(result);
		assert.ok(typeof result === "object");
	});
});

describe("parseMarkdown - emoji", () => {
	it("renders emoji shortcodes", () => {
		const result = parseMarkdown("Hello :wave:");
		const stripped = stripAnsi(result);
		assert.ok(stripped.length > 0);
	});
});

describe("parseMarkdown - code block edge cases", () => {
	it("renders code block with special characters", () => {
		const result = parseMarkdown("```\n<tag>\n```");
		const stripped = stripAnsi(result);
		assert.ok(stripped.includes("tag"));
	});
});

describe("parseMarkdown - reflow text", () => {
	it("renders with reflow enabled via parseMarkdown", () => {
		const result = parseMarkdown("A long paragraph that should wrap at forty characters");
		assert.ok(typeof result === "string");
		assert.ok(result.length > 0);
	});
});

describe("parseMarkdown - emoji rendering", () => {
	it("renders multiple emoji shortcodes", () => {
		const result = parseMarkdown("Hello :wave: :smile: :rocket:");
		assert.ok(typeof result === "string");
		assert.ok(result.length > 0);
	});

	it("renders unknown emoji shortcode as text", () => {
		const result = parseMarkdown(":unknown_emoji_code:");
		assert.ok(typeof result === "string");
	});
});

describe("parseMarkdown - code block with syntax highlighting", () => {
	it("renders code block with language for highlighting", () => {
		const result = parseMarkdown("```javascript\nconst x = 1;\n```");
		assert.ok(typeof result === "string");
		assert.ok(result.length > 0);
	});

	it("renders code block with unknown language", () => {
		const result = parseMarkdown("```unknownlang\nsome code\n```");
		assert.ok(typeof result === "string");
		assert.ok(result.length > 0);
	});
});

describe("parseMarkdown - nested lists", () => {
	// Regression: nested list siblings must render on consecutive lines with
	// no blank line between them. Each nesting level previously added an
	// extra \n, producing erroneously blank lines in the TUI.
	it("renders nested siblings without blank lines between them", () => {
		const result = stripAnsi(parseMarkdown("- parent\n  - child one\n  - child two\n- next"));
		const lines = result.split("\n");
		const childOne = lines.findIndex((l) => l.includes("child one"));
		const childTwo = lines.findIndex((l) => l.includes("child two"));
		assert.ok(childOne !== -1 && childTwo !== -1, "both children rendered");
		assert.strictEqual(
			childTwo,
			childOne + 1,
			`nested siblings must be on consecutive lines, got:\n${result}`,
		);
		assert.ok(
			!result.includes("\n\n"),
			`no blank lines expected inside a tight list, got:\n${result}`,
		);
	});

	it("renders deeply nested siblings without blank lines", () => {
		const result = stripAnsi(parseMarkdown("- a\n  - b\n    - c\n    - d\n  - e\n- f"));
		const lines = result.split("\n");
		const c = lines.findIndex((l) => l.includes("c"));
		const d = lines.findIndex((l) => l.includes("d"));
		assert.ok(c !== -1 && d !== -1);
		assert.strictEqual(d, c + 1, `deep siblings must be consecutive:\n${result}`);
		assert.ok(!result.includes("\n\n"), `no blank lines expected:\n${result}`);
	});

	it("renders nested siblings under a labeled parent without blank lines", () => {
		const result = stripAnsi(
			parseMarkdown(
				"* Details:\n    * src/config/config.js — deleted field\n    * src/provider/openai.js — removed bypass\n* Artifacts:\n    * PR: https://x.com/1",
			),
		);
		assert.ok(!result.includes("\n\n"), `no blank lines expected:\n${result}`);
		const lines = result.split("\n");
		const a = lines.findIndex((l) => l.includes("config.js"));
		const b = lines.findIndex((l) => l.includes("openai.js"));
		assert.strictEqual(b, a + 1, `siblings must be consecutive:\n${result}`);
	});

	it("renders nested unordered list", () => {
		const result = parseMarkdown("- item 1\n  - nested item\n- item 2");
		assert.ok(typeof result === "string");
		assert.ok(result.includes("item 1"));
		assert.ok(result.includes("nested item"));
	});

	it("renders nested ordered list", () => {
		const result = parseMarkdown("1. first\n   1. nested\n2. second");
		assert.ok(typeof result === "string");
		assert.ok(result.includes("first"));
		assert.ok(result.includes("nested"));
	});
});

describe("parseMarkdown - mixed lists", () => {
	it("renders ordered list inside unordered", () => {
		const result = parseMarkdown("- item\n  1. nested ordered\n- another");
		assert.ok(typeof result === "string");
		assert.ok(result.includes("nested ordered"));
	});
});

describe("parseMarkdown - definition list style", () => {
	it("renders term and definition", () => {
		const result = parseMarkdown("Term\n: Definition");
		assert.ok(typeof result === "string");
	});
});

describe("parseMarkdown - escaped characters", () => {
	it("renders escaped asterisk", () => {
		const result = parseMarkdown("\\*not italic\\*");
		assert.ok(typeof result === "string");
		assert.ok(result.includes("*"));
	});

	it("renders escaped backtick", () => {
		const result = parseMarkdown("\\`not code\\`");
		assert.ok(typeof result === "string");
	});
});

describe("deIndentListCodeBlock - list-shaped code block normalization", () => {
	it("de-indents content with 4+ space indent where all lines are list items", () => {
		const result = deIndentListCodeBlock("    * one\n    * two");
		assert.strictEqual(result, "* one\n* two");
	});

	it("returns genuine code blocks unchanged", () => {
		const code = "    const x = 1;\n    return x;";
		assert.strictEqual(deIndentListCodeBlock(code), code);
	});

	it("returns mixed list-like and non-list content unchanged", () => {
		const mixed = "    * not a list\n    const y = 2;";
		assert.strictEqual(deIndentListCodeBlock(mixed), mixed);
	});

	it("returns content with less than 4 space indent unchanged", () => {
		const shallow = "  * one\n  * two";
		assert.strictEqual(deIndentListCodeBlock(shallow), shallow);
	});

	it("returns empty and whitespace-only input unchanged", () => {
		assert.strictEqual(deIndentListCodeBlock(""), "");
		assert.strictEqual(deIndentListCodeBlock("   "), "   ");
	});

	it("de-indents by the common indent unit, preserving relative nesting", () => {
		const result = deIndentListCodeBlock("* top\n        * mid\n            * deep");
		assert.strictEqual(result, "* top\n* mid\n    * deep");
	});

	it("de-indents an over-indented nested list by the nesting unit", () => {
		const result = deIndentListCodeBlock(
			"- top item\n        - nested one\n\n        - nested two",
		);
		assert.strictEqual(result, "- top item\n- nested one\n\n- nested two");
	});

	it("de-indents a flat over-indented list to zero", () => {
		const result = deIndentListCodeBlock("        * one\n\n        * two");
		assert.strictEqual(result, "* one\n\n* two");
	});
});

describe("parseMarkdown - list-shaped code block normalization", () => {
	it("renders over-indented nested list without blank lines between siblings", () => {
		const result = stripAnsi(
			parseMarkdown(
				"    * Status: completed\n    * Details:\n        * item one\n\n        * item two\n    * Artifacts:",
			),
		);
		const lines = result.split("\n");
		const one = lines.findIndex((l) => l.includes("item one"));
		const two = lines.findIndex((l) => l.includes("item two"));
		assert.ok(one !== -1 && two !== -1, "both items rendered");
		assert.strictEqual(two, one + 1, `siblings must be consecutive:\n${result}`);
		assert.ok(!result.includes("\n\n"), `no blank lines expected:\n${result}`);
	});

	it("preserves genuine code blocks", () => {
		const result = stripAnsi(parseMarkdown("    const x = 1;\n    return x;"));
		assert.ok(result.includes("const x = 1"));
		assert.ok(result.includes("return x"));
	});

	it("preserves mixed list-like and non-list content as code", () => {
		const result = stripAnsi(parseMarkdown("    * not a list\n    const y = 2;"));
		assert.ok(result.includes("not a list"));
		assert.ok(result.includes("const y = 2"));
	});

	it("renders 8-space over-indented nested list with correct relative indent", () => {
		const result = stripAnsi(
			parseMarkdown("* top item\n        * nested one\n\n        * nested two"),
		);
		const lines = result.split("\n");
		const one = lines.findIndex((l) => l.includes("nested one"));
		const two = lines.findIndex((l) => l.includes("nested two"));
		assert.ok(one !== -1 && two !== -1, "both items rendered");
		assert.strictEqual(two, one + 1, `siblings must be consecutive:\n${result}`);
		assert.ok(!result.includes("\n\n"), `no blank lines expected:\n${result}`);
		const indentOf = (line) => line.length - line.trimStart().length;
		const top = lines.findIndex((l) => l.includes("top item"));
		assert.ok(
			indentOf(lines[one]) > indentOf(lines[top]),
			`nested item must be indented deeper than parent:\n${result}`,
		);
	});
});

describe("parseMarkdown - line break rendering", () => {
	it("renders hard line break with reflow", () => {
		const result = parseMarkdown("Line 1  \nLine 2");
		assert.ok(typeof result === "string");
		assert.ok(result.length > 0);
	});
});

describe("parseMarkdown - text token rendering", () => {
	it("renders plain text token", () => {
		const result = parseMarkdown("Just plain text");
		assert.ok(typeof result === "string");
		assert.ok(result.includes("plain text"));
	});
});

describe("parseMarkdown - cache behavior", () => {
	it("returns cached result for repeated content", () => {
		const first = parseMarkdown("# Hello");
		const second = parseMarkdown("# Hello");
		assert.strictEqual(first, second);
	});
});

describe("parseMarkdown - empty and edge inputs", () => {
	it("handles whitespace-only input", () => {
		const result = parseMarkdown("   ");
		assert.ok(typeof result === "string");
	});

	it("handles input with only newlines", () => {
		const result = parseMarkdown("\n\n\n");
		assert.ok(typeof result === "string");
	});

	it("handles input with only special characters", () => {
		const result = parseMarkdown("@#$%^&*()");
		assert.ok(typeof result === "string");
	});
});

describe("parseMarkdown - definition lists", () => {
	it("renders definition list", () => {
		const result = parseMarkdown("First Term\n: This is the definition");
		assert.ok(typeof result === "string");
	});
});

describe("parseMarkdown - footnotes", () => {
	it("renders footnote reference", () => {
		const result = parseMarkdown("Some text[^1]\n\n[^1]: The footnote");
		assert.ok(typeof result === "string");
	});
});

describe("TerminalRenderer - checkbox", () => {
	it("renders checked checkbox", () => {
		const renderer = createTerminalRenderer();
		const result = renderer.checkbox({ checked: true });
		assert.strictEqual(result, "[X] ");
	});

	it("renders unchecked checkbox", () => {
		const renderer = createTerminalRenderer();
		const result = renderer.checkbox({ checked: false });
		assert.strictEqual(result, "[ ] ");
	});
});
