/**
 * PPTX read implementation — extracts content from PowerPoint presentations
 * (.pptx) to markdown.
 * @module tools/pptx/read
 */

import { readFile } from "node:fs/promises";
import { extractZipXml, validateFormat } from "../common.js";
import { pptxToMarkdown } from "./pptxParser.js";

/**
 * Extract content from a PPTX file.
 * @param {object} input - Action input
 * @param {string} input.filePath - Path to the PPTX file
 * @returns {Promise<{ ok: boolean, format?: string, content?: string, error?: string }>} Structured result
 */
export async function pptxReadImpl(input) {
	const { filePath } = input;

	// Validate format
	const validation = validateFormat(filePath);
	if (!validation.valid) {
		return { ok: false, error: validation.error };
	}

	// Read file
	try {
		await readFile(filePath);
	} catch (err) {
		return { ok: false, error: `Failed to read file: ${err.message}` };
	}

	// Extract ZIP content
	let zipContent;
	try {
		zipContent = await extractZipXml(filePath);
	} catch (err) {
		return { ok: false, error: `ZIP extraction failed: ${err.message}` };
	}

	// Extract presentation content
	const markdown = await pptxToMarkdown(zipContent);

	return {
		ok: true,
		format: "markdown",
		content: markdown || "(empty presentation)",
	};
}
