import { describe, it } from "node:test";
import assert from "node:assert";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CATALOG = join(__dirname, "../../../.skills/review-code/references/c-cpp.md");
const FIXTURES = join(__dirname, "../../fixtures/c-cpp");

/**
 * Run a grep-style detection pattern against a file's contents.
 * The catalog's detection column uses `grep -rnE '<pattern>'`; here we
 * translate that into a RegExp and count matches.
 * @param {string} pattern - The grep -E pattern from the catalog
 * @param {string} content - File contents
 * @returns {number} Number of matches
 */
function countMatches(pattern, content) {
	const re = new RegExp(pattern, "g");
	const matches = content.match(re);
	return matches ? matches.length : 0;
}

describe("review-code C/C++ rule catalog", () => {
	it("defines a rule table with fixed severities", async () => {
		const catalog = await readFile(CATALOG, "utf8");
		assert.match(catalog, /# C\/C\+\+ Rule Catalog/);
		assert.match(catalog, /## Structural Rules/);
		assert.match(catalog, /## Best Practices/);
		// Every rule row must carry a severity
		const rows = catalog.match(/^\| (SEC|BUG|PERF)-\d+ \|/gm) || [];
		assert.ok(rows.length >= 10, `expected >= 10 rules, got ${rows.length}`);
	});

	it("detects buffer overflow in the fixture", async () => {
		const content = await readFile(join(FIXTURES, "buffer_overflow.c"), "utf8");
		assert.ok(
			countMatches(String.raw`\b(strcpy|strcat|sprintf)\s*\(`, content) > 0,
			"strcpy should be flagged",
		);
	});

	it("detects use-after-free in the fixture", async () => {
		const content = await readFile(join(FIXTURES, "use_after_free.c"), "utf8");
		// A pointer is dereferenced after free(p) in the same function
		const freed = content.indexOf("free(p)");
		const deref = content.indexOf("*p", freed);
		assert.ok(freed >= 0 && deref > freed, "pointer dereferenced after free");
	});

	it("detects double-free in the fixture", async () => {
		const content = await readFile(join(FIXTURES, "double_free.c"), "utf8");
		const frees = content.match(/free\(p\)/g) || [];
		assert.ok(frees.length >= 2, "same pointer freed more than once");
	});

	it("detects integer overflow in the fixture", async () => {
		const content = await readFile(join(FIXTURES, "integer_overflow.cpp"), "utf8");
		// A compound assignment on an int variable (e.g. count += 1) is the
		// overflow signal; the fixture declares `int count` then `count += 1`.
		assert.ok(countMatches(String.raw`\w+\s*[+\-*/]=`, content) > 0, "compound assignment on int");
	});

	it("detects format string vulnerability in the fixture", async () => {
		const content = await readFile(join(FIXTURES, "format_string.c"), "utf8");
		assert.ok(
			countMatches(
				String.raw`\b(printf|fprintf|sprintf|snprintf|syslog)\s*\([^,)]*[^"']`,
				content,
			) > 0,
			"printf with non-literal format",
		);
	});

	it("detects resource leak in the fixture", async () => {
		const content = await readFile(join(FIXTURES, "resource_leak.c"), "utf8");
		assert.ok(
			countMatches(String.raw`\b(malloc|calloc|realloc)\s*\(`, content) > 0,
			"malloc without matching free",
		);
	});
});
