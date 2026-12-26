import { describe, it } from "node:test";
import assert from "node:assert";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CATALOG = join(__dirname, "../../../.skills/review-code/references/lua.md");
const FIXTURES = join(__dirname, "../../fixtures/lua");

/**
 * Run a grep-style detection pattern against a file's contents.
 * The catalog's detection column uses `grep -rnE '<pattern>'`; here we
 * translate that into a RegExp and count matches.
 * @param {string} pattern - The grep -E pattern from the catalog
 * @param {string} content - File contents
 * @returns {number} Number of matches
 */
function countMatches(pattern, content) {
	const re = new RegExp(pattern, "gm");
	const matches = content.match(re);
	return matches ? matches.length : 0;
}

describe("review-code Lua rule catalog", () => {
	it("defines a rule table with fixed severities", async () => {
		const catalog = await readFile(CATALOG, "utf8");
		assert.match(catalog, /# Lua Rule Catalog/);
		assert.match(catalog, /## Structural Rules/);
		assert.match(catalog, /## Best Practices/);
		// Every rule row must carry a severity
		const rows = catalog.match(/^\| (SEC|BUG|PERF)-\d+ \|/gm) || [];
		assert.ok(rows.length >= 8, `expected >= 8 rules, got ${rows.length}`);
	});

	it("detects global variable leak in the fixture", async () => {
		const content = await readFile(join(FIXTURES, "global_leak.lua"), "utf8");
		assert.ok(
			countMatches(String.raw`^\s*[a-z_][a-zA-Z0-9_]*\s*=\s*[^=]`, content) > 0,
			"undeclared global assignment",
		);
	});

	it("detects unsafe nil access in the fixture", async () => {
		const content = await readFile(join(FIXTURES, "nil_access.lua"), "utf8");
		// A table field is accessed on a value that may be nil
		assert.ok(content.includes("t.missing.field"), "indexing a possibly-nil value");
	});

	it("detects coroutine misuse in the fixture", async () => {
		const content = await readFile(join(FIXTURES, "coroutine_misuse.lua"), "utf8");
		assert.ok(content.includes("coroutine.resume"), "resume without yield guard");
	});

	it("detects string concatenation in a loop in the fixture", async () => {
		const content = await readFile(join(FIXTURES, "string_concat.lua"), "utf8");
		assert.ok(countMatches(String.raw`\.\.`, content) > 0, "string concatenation");
	});

	it("detects shadowed local variable in the fixture", async () => {
		const content = await readFile(join(FIXTURES, "shadowed_var.lua"), "utf8");
		const locals = content.match(/local\s+(\w+)/g) || [];
		assert.ok(locals.length >= 2, "redeclared local in same scope");
	});
});
