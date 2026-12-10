import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import {
	chunkContentTokens,
	chunkFile,
	DEFAULT_TOKEN_BUDGET,
	DEFAULT_TOKEN_OVERLAP,
} from "../../../src/vector/chunker.js";

/**
 * Deterministic stub tokenizer: one token per whitespace-delimited word.
 * Keeps these tests fast and independent of the real model download.
 * @param {string} text - Text to "tokenize"
 * @returns {{input_ids: {dims: number[]}}}
 */
function stubTokenizer(text) {
	const words = String(text ?? "")
		.split(/\s+/)
		.filter(Boolean);
	return { input_ids: { dims: [1, words.length] } };
}

describe("chunkContentTokens", () => {
	it("returns empty array for empty content", async () => {
		const result = await chunkContentTokens("test.js", "", { tokenizer: stubTokenizer });
		assert.strictEqual(result.length, 0);
	});

	it("returns empty array for null content", async () => {
		const result = await chunkContentTokens("test.js", null, { tokenizer: stubTokenizer });
		assert.strictEqual(result.length, 0);
	});

	it("returns a single chunk for content within the token budget", async () => {
		const content = "alpha beta gamma delta epsilon zeta";
		const result = await chunkContentTokens("test.js", content, {
			tokenBudget: 100,
			tokenizer: stubTokenizer,
		});
		assert.strictEqual(result.length, 1);
		assert.strictEqual(result[0].lineStart, 1);
		assert.strictEqual(result[0].lineEnd, 1);
		assert.strictEqual(result[0].filePath, "test.js");
	});

	it("splits content exceeding the token budget into multiple chunks", async () => {
		const lines = Array.from({ length: 200 }, (_, i) => `word${i} filler text here`);
		const result = await chunkContentTokens("test.js", lines.join("\n"), {
			tokenBudget: 50,
			tokenOverlap: 8,
			tokenizer: stubTokenizer,
		});
		assert.ok(result.length >= 2, `Expected at least 2 chunks, got ${result.length}`);
		assert.strictEqual(result[0].lineStart, 1);
	});

	it("never emits a chunk exceeding the token budget", async () => {
		const lines = Array.from({ length: 300 }, (_, i) => `line number ${i} with filler words`);
		const result = await chunkContentTokens("test.js", lines.join("\n"), {
			tokenBudget: 64,
			tokenOverlap: 8,
			tokenizer: stubTokenizer,
		});
		assert.ok(result.length > 0);
		for (const chunk of result) {
			const tokens = stubTokenizer(chunk.content).input_ids.dims[1];
			// A single line longer than the budget is emitted whole rather than
			// split mid-line, so allow for that case.
			const lineTokens = Math.max(
				...chunk.content.split("\n").map((l) => stubTokenizer(l).input_ids.dims[1]),
			);
			assert.ok(
				tokens <= 64 || lineTokens > 64,
				`Chunk lines ${chunk.lineStart}-${chunk.lineEnd} has ${tokens} tokens, over budget`,
			);
		}
	});

	it("round-trips lineStart/lineEnd to exactly the embedded text", async () => {
		const lines = Array.from({ length: 120 }, (_, i) => `source line ${i} padding words here`);
		const content = lines.join("\n");
		const result = await chunkContentTokens("test.js", content, {
			tokenBudget: 40,
			tokenOverlap: 6,
			tokenizer: stubTokenizer,
		});
		assert.ok(result.length > 1);
		for (const chunk of result) {
			const selected = lines.slice(chunk.lineStart - 1, chunk.lineEnd).join("\n");
			assert.strictEqual(
				selected,
				chunk.content,
				`Lines ${chunk.lineStart}-${chunk.lineEnd} do not select the chunk content`,
			);
		}
	});

	it("places the overlap inside the next chunk's window", async () => {
		const lines = Array.from({ length: 100 }, (_, i) => `line${i} token token token`);
		const result = await chunkContentTokens("test.js", lines.join("\n"), {
			tokenBudget: 30,
			tokenOverlap: 10,
			tokenizer: stubTokenizer,
		});
		assert.ok(result.length >= 2);
		// The next chunk starts at or before the previous chunk's end, so the
		// boundary text is embedded in both.
		assert.ok(
			result[1].lineStart <= result[0].lineEnd,
			`Overlap missing: chunk0 ends at ${result[0].lineEnd}, chunk1 starts at ${result[1].lineStart}`,
		);
	});

	it("does not emit empty or whitespace-only chunks", async () => {
		const result = await chunkContentTokens("test.js", "\n", { tokenizer: stubTokenizer });
		assert.strictEqual(result.length, 0);

		const spaces = await chunkContentTokens("test.js", "   \n  \n", {
			tokenizer: stubTokenizer,
		});
		assert.strictEqual(spaces.length, 0);
	});

	it("handles CRLF line endings", async () => {
		const result = await chunkContentTokens("test.js", "alpha\r\nbeta\r\n", {
			tokenBudget: 100,
			tokenizer: stubTokenizer,
		});
		assert.strictEqual(result.length, 1);
		assert.ok(!result[0].content.includes("\r"), "CRLF should be normalized");
	});

	it("ignores the phantom line from a trailing newline", async () => {
		const result = await chunkContentTokens("test.js", "a\nb\nc\n", {
			tokenBudget: 100,
			tokenizer: stubTokenizer,
		});
		assert.strictEqual(result[0].lineEnd, 3);
	});

	it("rejects an invalid token budget", async () => {
		await assert.rejects(() =>
			chunkContentTokens("t.js", "a", { tokenBudget: 0, tokenizer: stubTokenizer }),
		);
		await assert.rejects(() =>
			chunkContentTokens("t.js", "a", {
				tokenBudget: 10,
				tokenOverlap: 10,
				tokenizer: stubTokenizer,
			}),
		);
		await assert.rejects(() =>
			chunkContentTokens("t.js", "a", {
				tokenBudget: 10,
				tokenOverlap: -1,
				tokenizer: stubTokenizer,
			}),
		);
	});

	it("exposes sane defaults", () => {
		assert.strictEqual(DEFAULT_TOKEN_BUDGET, 384);
		assert.strictEqual(DEFAULT_TOKEN_OVERLAP, 32);
		assert.ok(
			DEFAULT_TOKEN_BUDGET < 512,
			"Token budget must leave headroom under the model's 512-token limit",
		);
	});
});

describe("chunkFile", () => {
	/** @type {string} */
	let tmpDir;

	before(() => {
		tmpDir = mkdtempSync(join(process.cwd(), "tmp", "chunkfile-"));
	});

	after(() => {
		rmSync(tmpDir, { recursive: true, force: true });
	});

	it("returns empty array for binary extension", async () => {
		const result = await chunkFile(join(tmpDir, "image.png"), { tokenizer: stubTokenizer });
		assert.strictEqual(result.length, 0);
	});

	it("returns empty array for non-existent file", async () => {
		const result = await chunkFile(join(tmpDir, "nonexistent.js"), { tokenizer: stubTokenizer });
		assert.strictEqual(result.length, 0);
	});

	it("returns empty array for file exceeding maxFileSize", async () => {
		const filePath = join(tmpDir, "large.js");
		writeFileSync(filePath, "x");
		const result = await chunkFile(filePath, { maxFileSize: 0, tokenizer: stubTokenizer });
		assert.strictEqual(result.length, 0);
	});

	it("returns empty array for binary content (null bytes)", async () => {
		const filePath = join(tmpDir, "binary.js");
		writeFileSync(filePath, "text\x00with\x00nulls");
		const result = await chunkFile(filePath, {
			maxFileSize: 524288,
			tokenizer: stubTokenizer,
		});
		assert.strictEqual(result.length, 0);
	});

	it("chunks a valid text file", async () => {
		const filePath = join(tmpDir, "valid.js");
		writeFileSync(filePath, "line1\nline2\nline3\n");
		const result = await chunkFile(filePath, {
			tokenBudget: 100,
			tokenOverlap: 10,
			maxFileSize: 524288,
			tokenizer: stubTokenizer,
		});
		assert.strictEqual(result.length, 1);
		assert.strictEqual(result[0].lineStart, 1);
		assert.strictEqual(result[0].lineEnd, 3);
	});

	it("returns empty array when the file cannot be read", async () => {
		// A directory passes the stat/size check but fails on read.
		const result = await chunkFile(tmpDir, {
			maxFileSize: 524288,
			tokenizer: stubTokenizer,
		});
		assert.strictEqual(result.length, 0);
	});
});
