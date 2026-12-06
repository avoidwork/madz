/**
 * PPTX domain tool — dispatches on an `action` enum.
 * `read` extracts a presentation to markdown; `create` builds one from
 * structured content.
 * @module tools/pptx
 */

import { z } from "zod";
import { tool } from "@langchain/core/tools";
import PptxGenJS from "pptxgenjs";
import { resolve, dirname, join } from "node:path";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { loadConfig } from "../../config/loader.js";
import { pptxReadImpl } from "./read.js";

// ---------------------------------------------------------------------------
// Error class
// ---------------------------------------------------------------------------

/**
 * Error thrown when PPTX creation fails.
 */
export class PptxError extends Error {
	/**
	 * @param {string} message - Error message
	 * @param {string} [reason] - Reason for the failure
	 */
	constructor(message, reason) {
		super(message);
		this.name = "PptxError";
		this.reason = reason || null;
	}
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const SUPPORTED_IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "gif", "bmp"]);
const DEFAULT_FONT = "Arial";
const MIN_FONT_SIZE = 6;

// ---------------------------------------------------------------------------
// Zod schemas
// ---------------------------------------------------------------------------

/**
 * Image placement on a slide.
 */
const imageSchema = z.object({
	path: z.string().describe("Absolute path to the image file"),
	x: z.number().min(0).optional().describe("X position in inches"),
	y: z.number().min(0).optional().describe("Y position in inches"),
	w: z.number().min(0.1).optional().describe("Width in inches"),
	h: z.number().min(0.1).optional().describe("Height in inches"),
});

/**
 * Table definition for a slide.
 */
const tableSchema = z.object({
	headers: z.array(z.string()).optional().describe("Header row labels"),
	rows: z.array(z.array(z.string())).describe("Table data rows"),
	options: z
		.object({
			colW: z.array(z.number()).optional().describe("Column widths in inches"),
			fill: z
				.object({ color: z.string().regex(/^#[0-9A-Fa-f]{6}$/) })
				.optional()
				.describe("Cell fill color"),
			border: z
				.object({
					type: z.string().optional().describe("Border style"),
					color: z
						.string()
						.regex(/^#[0-9A-Fa-f]{6}$/)
						.optional()
						.describe("Border color"),
					pt: z.number().int().min(0).max(50).optional().describe("Border thickness in points"),
				})
				.optional()
				.describe("Border settings"),
		})
		.optional()
		.describe("Table styling options"),
});

/**
 * A single slide definition.
 */
const slideSchema = z.object({
	layout: z
		.enum(["title", "content", "two-column", "comparison", "quote", "image-only"])
		.optional()
		.default("content")
		.describe("Slide layout type"),
	title: z.string().max(200).optional().describe("Slide title"),
	content: z
		.string()
		.max(5000)
		.optional()
		.describe("Slide body content (supports \\n for line breaks)"),
	subtitle: z.string().max(500).optional().describe("Subtitle text (title layout)"),
	images: z.array(imageSchema).optional().describe("Images to embed on the slide"),
	tables: z.array(tableSchema).optional().describe("Tables to render on the slide"),
	quote: z.string().max(2000).optional().describe("Quote text (quote layout)"),
	quoteAttribution: z.string().max(200).optional().describe("Quote attribution (quote layout)"),
	backgroundColor: z
		.string()
		.regex(/^#[0-9A-Fa-f]{6}$/)
		.optional()
		.describe("Slide background color"),
});

/**
 * Full presentation input schema.
 */
export const pptxCreateSchema = z.object({
	outputPath: z
		.string()
		.optional()
		.describe("Absolute path for the output .pptx file (defaults to config.memory.toolsDir)"),
	slideWidth: z
		.number()
		.min(9)
		.max(20)
		.optional()
		.describe("Slide width in inches (default 13.33)"),
	slideHeight: z
		.number()
		.min(7.5)
		.max(15)
		.optional()
		.describe("Slide height in inches (default 7.5)"),
	slides: z.array(slideSchema).min(0).describe("Array of slide definitions"),
});

// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------

/**
 * Validate that an image file has a supported extension and valid content.
 * @param {string} imagePath - Absolute path to the image file
 * @returns {Promise<{ valid: boolean, error?: string }>}
 */
export async function validateImagePath(imagePath) {
	const ext = imagePath.split(".").pop()?.toLowerCase();
	if (!ext || !SUPPORTED_IMAGE_EXTENSIONS.has(ext)) {
		return {
			valid: false,
			error: `Unsupported image format: .${ext}. Supported: ${[...SUPPORTED_IMAGE_EXTENSIONS].sort().join(", ")}`,
		};
	}

	// Magic bytes validation — only if file exists
	const magicBytes = {
		png: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
		jpg: Buffer.from([0xff, 0xd8, 0xff]),
		gif: Buffer.from([0x47, 0x49, 0x46, 0x38]),
		bmp: Buffer.from([0x42, 0x4d]),
	};

	const expected = magicBytes[ext];
	if (!expected) return { valid: true };

	try {
		const fd = await readFile(imagePath);

		for (let i = 0; i < expected.length; i++) {
			if (fd[i] !== expected[i]) {
				return {
					valid: false,
					error: `File ${imagePath} is not a valid ${ext} image (invalid magic bytes)`,
				};
			}
		}
	} catch {
		// File doesn't exist or can't be read — extension is valid, file will be validated at runtime
		return { valid: true };
	}

	return { valid: true };
}

/**
 * Validate that an output path is within the allowed write directory.
 * Prevents path traversal attacks.
 * @param {string} outputPath - The output file path
 * @param {string} [allowedDir] - Allowed write directory (defaults to CWD)
 * @returns {{ valid: boolean, error?: string }}
 */
export function validateOutputPath(outputPath, allowedDir) {
	const resolved = resolve(outputPath);
	const base = allowedDir || process.cwd();
	const resolvedBase = resolve(base);

	if (!resolved.startsWith(resolvedBase)) {
		return {
			valid: false,
			error: `Output path ${outputPath} is outside allowed directory ${base}`,
		};
	}

	return { valid: true };
}

// ---------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------

/**
 * Create text runs for a pptxgenjs text object, handling overflow.
 * @param {string} text - Raw text content
 * @param {object} [options] - Text formatting options
 * @param {number} [options.maxFontSize=44] - Maximum font size before shrinking
 * @returns {Array<{ text: string, options: object }>}
 */
export function createTextRuns(text, options = {}) {
	if (!text) return [];

	const { maxFontSize = 44 } = options;
	const lines = text.split("\n");
	const runs = [];

	for (const line of lines) {
		runs.push({
			text: line,
			options: {
				fontSize: maxFontSize,
				...options,
			},
		});
	}

	return runs;
}

/**
 * Shrink text to fit within a target width by reducing font size.
 * @param {string} text - Text to shrink
 * @param {number} targetWidth - Target width in inches
 * @param {number} [startSize=44] - Starting font size
 * @returns {{ text: string, options: { fontSize: number } & object }}
 */
export function shrinkToFit(text, targetWidth, startSize = 44) {
	let fontSize = startSize;
	const result = { text, options: { fontSize } };

	// Heuristic: estimate character width at current font size
	// Average character width ≈ fontSize * 0.6 for Arial
	const charWidth = fontSize * 0.6;
	const estimatedWidth = text.length * charWidth;

	if (estimatedWidth > targetWidth * 96) {
		fontSize = Math.max(MIN_FONT_SIZE, Math.floor((targetWidth * 96) / (text.length * 0.6)));
		result.options.fontSize = fontSize;
	}

	return result;
}

// ---------------------------------------------------------------------------
// Slide creation helpers
// ---------------------------------------------------------------------------

/**
 * Create a slide with the specified layout and content.
 * @param {PptxGenJS.Slide} slide - pptxgenjs slide instance
 * @param {object} slideDef - Parsed slide definition from schema
 * @returns {PptxGenJS.Slide} The slide instance (for chaining)
 */
export function createSlide(slide, slideDef) {
	const {
		layout = "content",
		title,
		content,
		subtitle,
		images = [],
		tables = [],
		quote,
		quoteAttribution,
		backgroundColor,
	} = slideDef;

	// Background color
	if (backgroundColor) {
		slide.background = { fill: backgroundColor };
	}

	// Layout-specific rendering
	switch (layout) {
		case "title":
			if (title) {
				slide.addText(title, {
					x: 1,
					y: 1.5,
					w: 11.33,
					h: 2,
					fontSize: 44,
					fontFamily: DEFAULT_FONT,
					bold: true,
					alignment: "center",
				});
			}
			if (subtitle) {
				slide.addText(subtitle, {
					x: 1,
					y: 3.5,
					w: 11.33,
					h: 1,
					fontSize: 24,
					fontFamily: DEFAULT_FONT,
					alignment: "center",
				});
			}
			break;

		case "quote":
			if (quote) {
				slide.addText(quote, {
					x: 2,
					y: 2,
					w: 9.33,
					h: 3,
					fontSize: 28,
					fontFamily: DEFAULT_FONT,
					italic: true,
					alignment: "center",
				});
			}
			if (quoteAttribution) {
				slide.addText(`— ${quoteAttribution}`, {
					x: 2,
					y: 5,
					w: 9.33,
					h: 0.75,
					fontSize: 16,
					fontFamily: DEFAULT_FONT,
					alignment: "center",
				});
			}
			break;

		case "image-only":
			// Image placement handled below
			break;

		default:
			// content, two-column, comparison
			if (title) {
				slide.addText(title, {
					x: 0.5,
					y: 0.5,
					w: 12.33,
					h: 1,
					fontSize: 32,
					fontFamily: DEFAULT_FONT,
					bold: true,
				});
			}

			if (content) {
				const lines = content.split("\n").filter((l) => l.trim());
				const bulletText = lines.map((line) => ({
					text: line,
					options: {
						fontSize: 18,
						fontFamily: DEFAULT_FONT,
						bullet: { type: "bullet", color: "363636", size: 18 },
					},
				}));

				slide.addText(bulletText, {
					x: 0.5,
					y: 1.8,
					w: 12.33,
					h: 5,
					lineSpacingMultiple: 1.3,
				});
			}

			if (layout === "two-column" || layout === "comparison") {
				// Add a vertical divider
				slide.addShape("rect", {
					x: 6.5,
					y: 1.5,
					w: 0.05,
					h: 5.5,
					fill: { color: "D9D9D9" },
				});
			}
			break;
	}

	// Images
	for (const img of images) {
		const imgDef = {
			path: img.path,
			x: img.x ?? 0.5,
			y: img.y ?? 1.5,
			w: img.w ?? 3,
			h: img.h ?? 2,
		};
		slide.addImage(imgDef);
	}

	// Tables
	for (const tbl of tables) {
		const rows = [];

		// Header row
		if (tbl.headers) {
			const headerCells = tbl.headers.map((h) => ({
				text: h,
				options: { bold: true, fill: { color: "363636" }, fontColor: "FFFFFF" },
			}));
			rows.push(headerCells);
		}

		// Data rows
		for (const row of tbl.rows) {
			const cells = row.map((cell) => ({
				text: cell,
				options: { fontColor: "333333" },
			}));
			rows.push(cells);
		}

		// Determine column width from headers or first row
		const numCols = tbl.headers?.length ?? tbl.rows?.[0]?.length ?? 1;
		const colW = tbl.options?.colW ?? Array(numCols).fill(2);

		slide.addTable(rows, {
			colW,
			border: { pt: 1, color: "CCCCCC", type: "solid" },
			fill: { color: "FFFFFF" },
			marginL: 0.2,
			marginR: 0.2,
			marginT: 0.2,
			marginB: 0.2,
		});
	}

	return slide;
}

// ---------------------------------------------------------------------------
// Create implementation
// ---------------------------------------------------------------------------

/**
 * Create a PowerPoint presentation from structured content.
 * @param {object} input - Action input matching pptxCreateSchema
 * @param {string} [input.outputPath] - Output file path (defaults to config.memory.toolsDir)
 * @param {number} [input.slideWidth] - Slide width in inches
 * @param {number} [input.slideHeight] - Slide height in inches
 * @param {Array} input.slides - Slide definitions
 * @param {object} [options] - Runtime options
 * @param {boolean} [options.filesystemWrite] - Whether `filesystem:write` is enabled
 * @returns {Promise<{ ok: boolean, message?: string, filePath?: string, slideCount?: number, error?: string }>} Structured result
 */
export async function pptxCreateImpl(input, options = {}) {
	const validated = pptxCreateSchema.safeParse(input);
	if (!validated.success) {
		return {
			ok: false,
			error: `Invalid input: ${validated.error.issues.map((e) => `${e.path.join(".")}: ${e.message}`).join(", ")}`,
		};
	}

	if (options.filesystemWrite === false) {
		return {
			ok: false,
			error: "The create action requires the filesystem:write permission",
		};
	}

	const { slideWidth, slideHeight, slides } = validated.data;
	const config = loadConfig();
	const toolsDir = config.memory?.toolsDir || "memory/tools/";
	const outputPath =
		validated.data.outputPath || join(config.appPath, toolsDir, `presentation-${Date.now()}.pptx`);

	// Validate output path
	const pathValidation = validateOutputPath(outputPath, config.appPath);
	if (!pathValidation.valid) {
		return { ok: false, error: pathValidation.error };
	}

	// Validate all image paths
	for (const slide of slides) {
		for (const img of slide.images || []) {
			const imgValidation = await validateImagePath(img.path);
			if (!imgValidation.valid) {
				return {
					ok: false,
					error: `Image validation failed: ${imgValidation.error}`,
				};
			}
		}
	}

	// Create presentation
	const pptx = new PptxGenJS();
	pptx.defineLayout({ name: "CUSTOM", width: slideWidth || 13.33, height: slideHeight || 7.5 });
	pptx.layout = "CUSTOM";

	// Create slides
	if (slides.length === 0) {
		pptx.addSlide();
	} else {
		for (const slideDef of slides) {
			const slide = pptx.addSlide();
			createSlide(slide, slideDef);
		}
	}

	// Create parent directory if it doesn't exist
	await mkdir(dirname(outputPath), { recursive: true });

	// Save presentation — use nodebuffer since writeFile({ filePath }) doesn't work in Node.js
	let buffer;
	try {
		buffer = await pptx.write("nodebuffer");
	} catch (err) {
		throw new PptxError(`Failed to generate presentation: ${err.message}`, "generate-failed");
	}

	try {
		await writeFile(outputPath, buffer);
	} catch (err) {
		throw new PptxError(`Failed to save presentation: ${err.message}`, "save-failed");
	}

	return {
		ok: true,
		message: `Presentation saved to ${outputPath}`,
		filePath: outputPath,
		slideCount: slides.length || 1,
	};
}

// ---------------------------------------------------------------------------
// Action dispatch
// ---------------------------------------------------------------------------

/**
 * Valid actions for the pptx domain tool.
 * @type {string[]}
 */
export const PPTX_ACTIONS = ["read", "create"];

/**
 * Dispatch the `pptx` domain tool on its `action` field.
 * @param {object} input - Tool input with action and action-specific fields
 * @param {string} input.action - Action to perform: read or create
 * @param {object} [options] - Runtime options
 * @param {boolean} [options.filesystemWrite] - Whether `filesystem:write` is enabled
 * @returns {Promise<{ ok: boolean, error?: string }>} Structured result
 */
export async function pptxImpl(input, options = {}) {
	const { action, ...actionInput } = input;

	if (!action || !PPTX_ACTIONS.includes(action)) {
		return {
			ok: false,
			error: `Invalid action: ${action}. Must be one of: ${PPTX_ACTIONS.join(", ")}`,
		};
	}

	switch (action) {
		case "read":
			return pptxReadImpl(actionInput);
		case "create":
			return pptxCreateImpl(actionInput, options);
		default:
			return { ok: false, error: `Invalid action: ${action}` };
	}
}

// ---------------------------------------------------------------------------
// Zod schema
// ---------------------------------------------------------------------------

/**
 * Schema for the pptx domain tool.
 *
 * A single flat object with an `action` enum so the serialized JSON schema is
 * a plain object rather than a top-level `oneOf`. Per-action field validity is
 * enforced in `superRefine` against the action's own requirements.
 */
export const pptxSchema = z
	.object({
		action: z.enum(PPTX_ACTIONS).describe("The pptx operation to perform"),
		filePath: z.string().optional().describe("Absolute path to the .pptx file (read action)"),
		outputPath: z
			.string()
			.optional()
			.describe("Absolute path for the output .pptx file (create action)"),
		slideWidth: z
			.number()
			.min(9)
			.max(20)
			.optional()
			.describe("Slide width in inches (create action)"),
		slideHeight: z
			.number()
			.min(7.5)
			.max(15)
			.optional()
			.describe("Slide height in inches (create action)"),
		slides: z.array(slideSchema).min(0).optional().describe("Slide definitions (create action)"),
	})
	.superRefine((data, ctx) => {
		const { action } = data;
		// Reject fields that only apply to a different action.
		const rejectField = (field, allowedActions) => {
			if (data[field] !== undefined && !allowedActions.includes(action)) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: [field],
					message: `'${field}' is only valid for the '${allowedActions.join("' or '")}' action`,
				});
			}
		};
		rejectField("filePath", ["read"]);
		rejectField("outputPath", ["create"]);
		rejectField("slideWidth", ["create"]);
		rejectField("slideHeight", ["create"]);
		rejectField("slides", ["create"]);

		if (action === "read" && !data.filePath) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["filePath"],
				message: "filePath is required for the 'read' action",
			});
		}

		if (action === "create" && data.slides === undefined) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["slides"],
				message: "slides is required for the 'create' action",
			});
		}
	});

// ---------------------------------------------------------------------------
// LangChain Tool instance
// ---------------------------------------------------------------------------

/**
 * LangChain Tool instance for the pptx domain.
 */
export const pptxTool = tool(pptxImpl, {
	name: "pptx",
	description:
		"PowerPoint (.pptx) domain tool. Dispatches on an `action` enum: `read` (extract a presentation to markdown, returning slide titles, bullet points, and speaker notes) and `create` (build a presentation from structured content, supporting multiple slide layouts, text formatting, image embedding, and tables). The create action requires the filesystem:write permission.",
	schema: pptxSchema,
});
