/**
 * Unit tests for the PDF extraction tool.
 * @module tests/unit/tools/pdfRead.test
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { pdfReadImpl } from "../../../src/tools/pdf/read.js";

describe("tools/pdf/read", () => {
	describe("pdfReadImpl", () => {
		it("should return an error for non-existent files", async () => {
			const result = await pdfReadImpl({ filePath: "/nonexistent/file.pdf" });
			const parsed = result;
			assert.strictEqual(parsed.ok, false);
			assert.ok(parsed.error.includes("Failed to read file"));
		});

		it("should return an error for unsupported formats", async () => {
			const result = await pdfReadImpl({ filePath: "document.txt" });
			const parsed = result;
			assert.strictEqual(parsed.ok, false);
			assert.ok(parsed.error.includes("Unsupported format"));
		});

		it("should return an error for files without extensions", async () => {
			const result = await pdfReadImpl({ filePath: "document" });
			const parsed = result;
			assert.strictEqual(parsed.ok, false);
			assert.ok(parsed.error.includes("No file extension"));
		});

		it("should return an error for non-PDF files with .pdf extension", async () => {
			const { writeFileSync } = await import("node:fs");
			writeFileSync("/tmp/test-fake-pdf.pdf", "This is not a real PDF file");
			const result = await pdfReadImpl({ filePath: "/tmp/test-fake-pdf.pdf" });
			const parsed = result;
			assert.strictEqual(parsed.ok, false);
			assert.ok(parsed.error.includes("PDF extraction failed"));
		});

		it("should handle invalid PDF gracefully", async () => {
			const { writeFileSync } = await import("node:fs");
			writeFileSync("/tmp/test-invalid-pdf.pdf", "Not a PDF at all");
			const result = await pdfReadImpl({ filePath: "/tmp/test-invalid-pdf.pdf" });
			const parsed = result;
			assert.strictEqual(parsed.ok, false);
		});
	});
});
