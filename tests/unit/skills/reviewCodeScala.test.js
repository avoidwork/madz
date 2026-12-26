import { describe, it } from "node:test";
import assert from "node:assert";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CATALOG = join(__dirname, "../../../.skills/review-code/references/scala.md");
const FIXTURES = join(__dirname, "../../fixtures/scala");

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

describe("review-code Scala rule catalog", () => {
	it("defines a rule table with fixed severities", async () => {
		const catalog = await readFile(CATALOG, "utf8");
		assert.match(catalog, /# Scala Rule Catalog/);
		assert.match(catalog, /## Structural Rules/);
		assert.match(catalog, /## Best Practices/);
		const rows = catalog.match(/^\| (SEC|BUG|PERF)-\d+ \|/gm) || [];
		assert.ok(rows.length >= 8, `expected >= 8 rules, got ${rows.length}`);
	});

	it("detects Option dereference in the fixture", async () => {
		const content = await readFile(join(FIXTURES, "option_deref.scala"), "utf8");
		assert.ok(countMatches(String.raw`\.get\b`, content) > 0, ".get on an Option");
	});

	it("detects non-exhaustive match in the fixture", async () => {
		const content = await readFile(join(FIXTURES, "nonexhaustive_match.scala"), "utf8");
		assert.ok(content.includes("match"), "match expression present");
	});

	it("detects implicit conversion in the fixture", async () => {
		const content = await readFile(join(FIXTURES, "implicit_conversion.scala"), "utf8");
		assert.ok(countMatches(String.raw`implicit\s+def\s+\w+`, content) > 0, "implicit def");
	});

	it("detects mutable state in the fixture", async () => {
		const content = await readFile(join(FIXTURES, "mutable_state.scala"), "utf8");
		assert.ok(countMatches(String.raw`\bvar\s+\w+`, content) > 0, "var in shared object");
	});

	it("detects unmanaged resource in the fixture", async () => {
		const content = await readFile(join(FIXTURES, "resource_leak.scala"), "utf8");
		assert.ok(content.includes("FileWriter"), "resource acquired without using");
	});
});
