/**
 * Unit tests for the shared tool-layer helpers.
 * @module tests/unit/tools/common.test
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { mkdirSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	validatePath,
	checkFileLimit,
	validateFormat,
	isZipFormat,
	usesXmlExtraction,
	getInternalPaths,
	getExtension,
	validateZip,
	getZipFileNames,
	extractZipXml,
	extractZipFile,
	extractZipGlob,
	ZipExtractionError,
	rejectFieldForAction,
	applyMapping,
	SUPPORTED_FORMATS,
	ZIP_FORMATS,
	PDF_FORMATS,
	ZIP_XML_FORMATS,
	INTERNAL_XML_PATHS,
} from "../../../src/tools/common.js";

// --- validatePath ---

describe("validatePath", () => {
	it("returns allowed for path within scope", () => {
		const result = validatePath("memory/test.md", ["memory/"]);
		assert.strictEqual(result.allowed, true);
		assert.ok(result.path);
	});

	it("returns denied for path outside scope", () => {
		const result = validatePath("/etc/passwd", ["memory/"]);
		assert.strictEqual(result.allowed, false);
		assert.ok(result.error.includes("Access denied"));
	});

	it("returns denied for path with parent traversal", () => {
		const result = validatePath("memory/../../../etc/passwd", ["memory/"]);
		assert.strictEqual(result.allowed, false);
	});

	it("allows when multiple scopes match", () => {
		const result = validatePath("skills/script.sh", ["memory/", "skills/"]);
		assert.strictEqual(result.allowed, true);
	});

	it("rejects with empty allowedPaths", () => {
		const result = validatePath("/any/path", []);
		assert.strictEqual(result.allowed, false);
	});
});

// --- checkFileLimit ---

describe("checkFileLimit", () => {
	const testDir = join(tmpdir(), "madz-checkfilelimit-" + Date.now());

	before(() => {
		mkdirSync(testDir, { recursive: true });
	});

	after(() => {
		if (existsSync(testDir)) {
			rmSync(testDir, { recursive: true, force: true });
		}
	});

	it("returns ok for small file", async () => {
		const filePath = join(testDir, "small.txt");
		writeFileSync(filePath, "hello");
		const result = await checkFileLimit(filePath, 1024 * 1024);
		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.size, 5);
	});

	it("returns error for file exceeding limit", async () => {
		const filePath = join(testDir, "large.txt");
		writeFileSync(filePath, "x".repeat(200));
		const result = await checkFileLimit(filePath, 100);
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("exceeds max read size"));
		assert.strictEqual(result.size, 200);
		assert.strictEqual(result.limit, 100);
	});

	it("returns error for nonexistent file", async () => {
		const result = await checkFileLimit("/nonexistent/path/file.txt", 1024 * 1024);
		assert.strictEqual(result.ok, false);
		assert.ok(result.error.includes("File not found"));
	});

	it("handles zero-byte file", async () => {
		const filePath = join(testDir, "empty.txt");
		writeFileSync(filePath, "");
		const result = await checkFileLimit(filePath, 1024 * 1024);
		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.size, 0);
	});
});
// --- format validation ---

describe("validateFormat", () => {
	it("validates docx files", () => {
		const result = validateFormat("document.docx");
		assert.strictEqual(result.valid, true);
		assert.strictEqual(result.format, "docx");
	});

	it("validates pptx files", () => {
		const result = validateFormat("presentation.pptx");
		assert.strictEqual(result.valid, true);
		assert.strictEqual(result.format, "pptx");
	});

	it("validates xlsx files", () => {
		const result = validateFormat("spreadsheet.xlsx");
		assert.strictEqual(result.valid, true);
		assert.strictEqual(result.format, "xlsx");
	});

	it("validates pdf files", () => {
		const result = validateFormat("document.pdf");
		assert.strictEqual(result.valid, true);
		assert.strictEqual(result.format, "pdf");
	});

	it("rejects unsupported formats", () => {
		const result = validateFormat("document.txt");
		assert.strictEqual(result.valid, false);
		assert.ok(result.error.includes("Unsupported format"));
	});

	it("rejects files without extensions", () => {
		const result = validateFormat("document");
		assert.strictEqual(result.valid, false);
		assert.ok(result.error.includes("No file extension"));
	});

	it("handles case-insensitive extensions", () => {
		const result = validateFormat("document.DOCX");
		assert.strictEqual(result.valid, true);
	});

	it("handles paths with directories", () => {
		const result = validateFormat("/path/to/document.docx");
		assert.strictEqual(result.valid, true);
		assert.strictEqual(result.format, "docx");
	});
});

describe("format sets", () => {
	it("SUPPORTED_FORMATS includes the document formats", () => {
		assert.ok(SUPPORTED_FORMATS.has("docx"));
		assert.ok(SUPPORTED_FORMATS.has("pptx"));
		assert.ok(SUPPORTED_FORMATS.has("xlsx"));
		assert.ok(SUPPORTED_FORMATS.has("pdf"));
	});

	it("ZIP_FORMATS excludes pdf", () => {
		assert.ok(!ZIP_FORMATS.has("pdf"));
	});

	it("PDF_FORMATS includes pdf", () => {
		assert.ok(PDF_FORMATS.has("pdf"));
	});

	it("ZIP_XML_FORMATS excludes epub", () => {
		assert.ok(!ZIP_XML_FORMATS.has("epub"));
	});

	it("INTERNAL_XML_PATHS defines docx paths", () => {
		assert.ok(INTERNAL_XML_PATHS.docx.includes("word/document.xml"));
	});

	it("isZipFormat returns true for docx", () => {
		assert.strictEqual(isZipFormat("docx"), true);
	});

	it("isZipFormat returns false for pdf", () => {
		assert.strictEqual(isZipFormat("pdf"), false);
	});

	it("usesXmlExtraction returns true for xlsx", () => {
		assert.strictEqual(usesXmlExtraction("xlsx"), true);
	});

	it("getInternalPaths returns null for unknown format", () => {
		assert.strictEqual(getInternalPaths("txt"), null);
	});
});

describe("getExtension", () => {
	it("extracts extension from simple filename", () => {
		assert.strictEqual(getExtension("file.txt"), "txt");
	});

	it("extracts extension from path with directories", () => {
		assert.strictEqual(getExtension("/path/to/file.docx"), "docx");
	});

	it("returns lowercase extension", () => {
		assert.strictEqual(getExtension("file.DOCX"), "docx");
	});

	it("returns null for file without extension", () => {
		assert.strictEqual(getExtension("file"), null);
	});

	it("handles multiple dots", () => {
		assert.strictEqual(getExtension("archive.tar.gz"), "gz");
	});

	it("handles empty path", () => {
		assert.strictEqual(getExtension(""), null);
	});
}); // --- ZIP extraction ---

describe("validateZip", () => {
	it("returns valid for a supported ZIP-based format", () => {
		const result = validateZip("test.docx");
		assert.strictEqual(result.valid, true);
	});

	it("returns invalid for unsupported formats", () => {
		const result = validateZip("test.txt");
		assert.strictEqual(result.valid, false);
	});

	it("returns invalid for files without extension", () => {
		const result = validateZip("test");
		assert.strictEqual(result.valid, false);
		assert.ok(result.error.includes("No file extension"));
	});

	it("returns invalid for unsupported format with a message", () => {
		const result = validateZip("/path/to/file.txt");
		assert.strictEqual(result.valid, false);
		assert.ok(result.error.includes("Unsupported format"));
	});

	it("returns valid for each ZIP-based format", () => {
		for (const fmt of ["docx", "xlsx", "pptx", "odt", "ods", "odp", "epub"]) {
			const result = validateZip(`/path/to/file.${fmt}`);
			assert.strictEqual(result.valid, true, `${fmt} should be valid`);
			assert.strictEqual(result.format, fmt);
		}
	});
});

describe("ZipExtractionError", () => {
	it("creates error with name and reason", () => {
		const err = new ZipExtractionError("Test error", "test-reason");
		assert.strictEqual(err.name, "ZipExtractionError");
		assert.strictEqual(err.reason, "test-reason");
		assert.strictEqual(err.message, "Test error");
	});

	it("creates error with null reason by default", () => {
		const err = new ZipExtractionError("Test error");
		assert.strictEqual(err.reason, null);
	});
});

describe("getZipFileNames", () => {
	it("throws ZipExtractionError for a non-ZIP file", async () => {
		await assert.rejects(getZipFileNames("test.txt"), { name: "ZipExtractionError" });
	});

	it("throws ZipExtractionError for a non-existent file", async () => {
		await assert.rejects(getZipFileNames("/tmp/nonexistent.zip"), {
			name: "ZipExtractionError",
		});
	});
});

describe("extractZipXml", () => {
	it("throws ZipExtractionError for a non-ZIP file", async () => {
		await assert.rejects(extractZipXml("test.txt"), { name: "ZipExtractionError" });
	});

	it("throws ZipExtractionError for a non-existent file", async () => {
		await assert.rejects(extractZipXml("/tmp/nonexistent.zip"), {
			name: "ZipExtractionError",
		});
	});
});

describe("extractZipFile", () => {
	it("throws ZipExtractionError for a non-existent file", async () => {
		await assert.rejects(extractZipFile("/tmp/nonexistent.zip", "word/document.xml"), {
			name: "ZipExtractionError",
		});
	});
});

describe("extractZipGlob", () => {
	it("throws ZipExtractionError for a non-existent file", async () => {
		await assert.rejects(extractZipGlob("/tmp/nonexistent.zip", "ppt/slides/slide*.xml"), {
			name: "ZipExtractionError",
		});
	});
});

// --- applyMapping ---

describe("applyMapping", () => {
	it("performs a flat key remap", () => {
		const result = applyMapping(
			{ firstName: "Alice", age: 30 },
			{ name: "firstName", years: "age" },
		);
		assert.deepStrictEqual(result, { name: "Alice", years: 30 });
	});

	it("supports nested dot-path remap", () => {
		const result = applyMapping(
			{ user: { firstName: "Alice", lastName: "Smith" } },
			{ name: { name: "user.firstName" }, surname: { surname: "user.lastName" } },
		);
		assert.deepStrictEqual(result, { name: "Alice", surname: "Smith" });
	});

	it("omits missing keys", () => {
		const result = applyMapping({ a: 1 }, { x: "a", y: "nonexistent" });
		assert.deepStrictEqual(result, { x: 1 });
	});

	it("passes through null and undefined values", () => {
		const result = applyMapping({ a: null, b: undefined, c: 42 }, { x: "a", y: "b", z: "c" });
		assert.deepStrictEqual(result, { x: null, y: undefined, z: 42 });
	});

	it("maps arrays of objects element-wise", () => {
		const result = applyMapping([{ name: "Alice" }, { name: "Bob" }], { n: "name" });
		assert.deepStrictEqual(result, [{ n: "Alice" }, { n: "Bob" }]);
	});

	it("handles empty rules object", () => {
		const result = applyMapping({ a: 1 }, {});
		assert.deepStrictEqual(result, {});
	});

	it("handles non-string rule values by skipping them", () => {
		const result = applyMapping({ a: 1 }, { x: 42, y: "a" });
		assert.deepStrictEqual(result, { y: 1 });
	});

	it("handles deeply nested paths through null intermediates", () => {
		const result = applyMapping({ a: null }, { x: { x: "a.b.c" } });
		assert.deepStrictEqual(result, {});
	});

	it("does not pollute the prototype via __proto__", () => {
		const result = applyMapping({ a: 1 }, { ["__proto__"]: "a", x: "a" });
		assert.deepStrictEqual(result, { x: 1 });
		assert.strictEqual({}.polluted, undefined);
	});

	it("does not pollute the prototype via constructor", () => {
		const result = applyMapping({ a: 1 }, { constructor: "a", x: "a" });
		assert.deepStrictEqual(result, { x: 1 });
		assert.strictEqual({}.polluted, undefined);
	});

	it("returns primitives unchanged", () => {
		assert.strictEqual(applyMapping(5, { x: "a" }), 5);
		assert.strictEqual(applyMapping("str", { x: "a" }), "str");
		assert.strictEqual(applyMapping(null, { x: "a" }), null);
	});

	it("uses own properties only (does not leak inherited keys)", () => {
		const result = applyMapping({ a: 1 }, { x: "toString" });
		assert.deepStrictEqual(result, {});
	});
});

// --- rejectFieldForAction ---

describe("rejectFieldForAction", () => {
	const makeCtx = () => {
		const issues = [];
		return {
			issues,
			addIssue: (issue) => issues.push(issue),
		};
	};

	it("adds no issue when field is present with an allowed action", () => {
		const ctx = makeCtx();
		const rejectField = rejectFieldForAction({ action: "resize", width: 100 }, ctx, "resize");
		rejectField("width", ["resize"]);
		assert.strictEqual(ctx.issues.length, 0);
	});

	it("adds an issue with correct path and message when field is present with a disallowed action", () => {
		const ctx = makeCtx();
		const rejectField = rejectFieldForAction({ action: "read", width: 100 }, ctx, "read");
		rejectField("width", ["resize"]);
		assert.strictEqual(ctx.issues.length, 1);
		assert.deepStrictEqual(ctx.issues[0].path, ["width"]);
		assert.strictEqual(ctx.issues[0].message, "'width' is only valid for the 'resize' action");
	});

	it("adds no issue when field is absent", () => {
		const ctx = makeCtx();
		const rejectField = rejectFieldForAction({ action: "read" }, ctx, "read");
		rejectField("width", ["resize"]);
		assert.strictEqual(ctx.issues.length, 0);
	});

	it("rejects a present field when allowedActions is empty", () => {
		const ctx = makeCtx();
		const rejectField = rejectFieldForAction({ action: "read", width: 100 }, ctx, "read");
		rejectField("width", []);
		assert.strictEqual(ctx.issues.length, 1);
		assert.strictEqual(ctx.issues[0].message, "'width' is only valid for the '' action");
	});

	it("treats a field explicitly set to undefined as absent", () => {
		const ctx = makeCtx();
		const rejectField = rejectFieldForAction({ action: "read", width: undefined }, ctx, "read");
		rejectField("width", ["resize"]);
		assert.strictEqual(ctx.issues.length, 0);
	});

	it("joins multiple allowed actions in the message", () => {
		const ctx = makeCtx();
		const rejectField = rejectFieldForAction({ action: "read", output: "x.png" }, ctx, "read");
		rejectField("output", ["resize", "convert"]);
		assert.strictEqual(ctx.issues.length, 1);
		assert.strictEqual(
			ctx.issues[0].message,
			"'output' is only valid for the 'resize' or 'convert' action",
		);
	});
});
