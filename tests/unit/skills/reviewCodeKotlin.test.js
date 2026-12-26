import { describe, it } from "node:test";
import assert from "node:assert";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CATALOG = join(__dirname, "../../../.skills/review-code/references/kotlin.md");
const FIXTURES = join(__dirname, "../../fixtures/kotlin");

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

describe("review-code Kotlin rule catalog", () => {
	it("defines a rule table with fixed severities", async () => {
		const catalog = await readFile(CATALOG, "utf8");
		assert.match(catalog, /# Kotlin Rule Catalog/);
		assert.match(catalog, /## Structural Rules/);
		assert.match(catalog, /## Best Practices/);
		// Every rule row must carry a severity
		const rows = catalog.match(/^\| (SEC|BUG|PERF)-\d+ \|/gm) || [];
		assert.ok(rows.length >= 8, `expected >= 8 rules, got ${rows.length}`);
	});

	it("detects hardcoded secrets in the fixture", async () => {
		const content = await readFile(join(FIXTURES, "hardcoded_secret.kt"), "utf8");
		assert.ok(
			countMatches(String.raw`(password|api[_-]?key|token|secret)\s*=\s*["'][^"']+["']`, content) >
				0,
			"hardcoded secret should be flagged",
		);
	});

	it("detects non-null assertion in the fixture", async () => {
		const content = await readFile(join(FIXTURES, "non_null_assertion.kt"), "utf8");
		assert.ok(countMatches(String.raw`\w+!!`, content) > 0, "non-null assertion should be flagged");
	});

	it("detects GlobalScope coroutine launch in the fixture", async () => {
		const content = await readFile(join(FIXTURES, "global_scope.kt"), "utf8");
		assert.ok(
			countMatches(String.raw`GlobalScope\.(launch|async)`, content) > 0,
			"GlobalScope launch should be flagged",
		);
	});

	it("detects mutable data class property in the fixture", async () => {
		const content = await readFile(join(FIXTURES, "mutable_data_class.kt"), "utf8");
		// A data class declares a `var` property
		assert.ok(
			countMatches(String.raw`data class \w+\([^)]*\bvar\b`, content) > 0,
			"mutable data class property should be flagged",
		);
	});

	it("detects object equality with == in the fixture", async () => {
		const content = await readFile(join(FIXTURES, "object_equality.kt"), "utf8");
		// Two String references compared with ==
		assert.ok(
			countMatches(String.raw`\b\w+\s*==\s*\w+`, content) > 0,
			"object equality should be flagged",
		);
	});
});
