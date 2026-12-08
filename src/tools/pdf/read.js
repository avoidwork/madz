/**
 * PDF read implementation — extracts text content from PDF files to markdown.
 * @module tools/pdf/read
 */

import { readFile } from "node:fs/promises";
import { pdfToMarkdown, PdfExtractionError } from "./pdfParser.js";
import { validateFormat } from "../common.js";

/**
 * Extract content from a PDF file.
 * @param {object} input - Action input
 * @param {string} input.filePath - Path to the PDF file
 * @returns {Promise<{ ok: boolean, format?: string, content?: string, reason?: string, error?: string }>} Structured result
 */
export async function pdfReadImpl(input) {
	const { filePath } = input;

	// Validate format
	const validation = validateFormat(filePath);
	if (!validation.valid) {
		return { ok: false, error: validation.error };
	}

	// Read file
	let buffer;
	try {
		buffer = await readFile(filePath);
	} catch (err) {
		return { ok: false, error: `Failed to read file: ${err.message}` };
	}

	// Extract text
	let markdown;
	try {
		markdown = await pdfToMarkdown(buffer);
	} catch (err) {
		if (err instanceof PdfExtractionError) {
			if (err.reason === "no-text") {
				return {
					ok: true,
					format: "markdown",
					content: "",
				};
			}
			return {
				ok: false,
				error: err.message,
				reason: err.reason,
			};
		}
		return { ok: false, error: `PDF extraction failed: ${err.message}` };
	}

	return {
		ok: true,
		format: "markdown",
		content: markdown || "(no extractable text)",
	};
}
