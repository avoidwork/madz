import { resolvePath } from "../sandbox/pathResolver.js";
import { stat as statAsync, access } from "node:fs/promises";
import { resolve } from "node:path";
import AdmZip from "adm-zip";
import { z } from "zod";
import { loadConfig } from "../config/loader.js";
import { getProjectCwd } from "../workspace/project.js";

const config = loadConfig();

/**
 * Build a zod superRefine helper that rejects fields which only apply to a
 * different action.
 * @param {object} data - The data object being validated
 * @param {z.RefinementCtx} ctx - The zod refinement context
 * @param {string} action - The current action
 * @returns {(field: string, allowedActions: string[]) => void} A closure that
 *   adds a custom issue when `field` is present but `action` is not in
 *   `allowedActions`
 */
export function rejectFieldForAction(data, ctx, action) {
	return (field, allowedActions) => {
		if (data[field] !== undefined && !allowedActions.includes(action)) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: [field],
				message: `'${field}' is only valid for the '${allowedActions.join("' or '")}' action`,
			});
		}
	};
}

/**
 * Apply key-mapping rules to a data object recursively.
 *
 * Supports flat remaps (`{ newKey: "oldKey" }`), nested dot-path remaps
 * (`{ newKey: { nestedNew: "a.b.c" } }`), arrays (mapped element-wise), and
 * null/undefined passthrough. Keys `__proto__` and `constructor` are skipped
 * to prevent prototype pollution.
 * @param {unknown} data - The data to transform
 * @param {Record<string, unknown>} rules - Mapping rules (newKey → oldKey or nested object)
 * @returns {unknown} The transformed data
 */
export function applyMapping(data, rules) {
	const transform = (obj) => {
		if (obj === null || obj === undefined) return obj;
		if (typeof obj !== "object") return obj;
		if (Array.isArray(obj)) return obj.map(transform);

		const result = {};
		for (const [newKey, oldKey] of Object.entries(rules)) {
			if (newKey === "__proto__" || newKey === "constructor") continue;
			if (typeof oldKey === "string" && Object.prototype.hasOwnProperty.call(obj, oldKey)) {
				result[newKey] = transform(obj[oldKey]);
			} else if (typeof oldKey === "object" && oldKey !== null) {
				for (const [nestedNew, nestedOld] of Object.entries(oldKey)) {
					if (nestedNew === "__proto__" || nestedNew === "constructor") continue;
					if (typeof nestedOld === "string") {
						const parts = nestedOld.split(".");
						let val = obj;
						for (const part of parts) {
							if (val === undefined || val === null) {
								val = undefined;
								break;
							}
							val = val[part];
						}
						if (val !== undefined) {
							result[nestedNew] = transform(val);
						}
					}
				}
			}
		}
		return result;
	};

	return transform(data);
}

/**
 * Resolve the effective base directory for a tool.
 * Prefers the active project cwd (set by the TUI when the user selects a
 * project), then falls back to `config.cwd`. This mirrors the `@` file picker,
 * which globs the active project directory.
 * @returns {string} The base directory for resolving relative paths
 */
export function resolveBaseDir() {
	return getProjectCwd() || config.cwd || process.cwd();
}

/**
 * Resolve the effective path for a tool action.
 * When `path` is omitted, defaults to the base directory. When `path` is
 * relative, resolves it against the base directory so the tool operates within
 * the active project rather than the process cwd.
 * @param {string} [path] - The requested path (may be relative or omitted)
 * @returns {string} The resolved absolute path
 */
export function resolveFilePath(path) {
	if (!path) return resolveBaseDir();
	if (resolve(path) === path) return path; // already absolute
	return resolve(resolveBaseDir(), path);
}

/**
 * Validate a file path against the sandbox allowlist.
 * @param {string} filePath - The file path to validate
 * @param {string[]} allowedPaths - List of allowed sandbox directories
 * @param {{ noFollow?: boolean }} [options] - `noFollow` leaves a symlink in the final
 *   path component unresolved, so the link itself (not its target) is checked
 * @returns {{ allowed: boolean, path: string, realPath?: string, error?: string }}
 */
export function validatePath(filePath, allowedPaths, options) {
	const { allowed, path, realPath } = resolvePath(filePath, allowedPaths, options);
	if (!allowed) {
		return { allowed: false, path, error: `Access denied: ${filePath} is outside sandbox scope` };
	}
	return { allowed: true, path, realPath };
}

/**
 * Read a file and check against max size limit.
 * @param {string} filePath - Resolved file path
 * @param {number} maxReadSize - Size limit in bytes
 * @returns {Promise<{ ok: boolean, size?: number, limit?: number, error?: string }>}
 */
export async function checkFileLimit(filePath, maxReadSize) {
	try {
		await access(filePath);
	} catch (_err) {
		return { ok: false, error: `File not found: ${filePath}` };
	}

	const stats = await statAsync(filePath);

	if (stats.size > maxReadSize) {
		return {
			ok: false,
			size: stats.size,
			limit: maxReadSize,
			error: `File size (${stats.size} bytes) exceeds max read size (${maxReadSize}). Use limit/offset to paginate.`,
		};
	}

	return { ok: true, size: stats.size };
}
// ---------------------------------------------------------------------------
// ZIP archive extraction (shared across docx, pptx, xlsx)
// ---------------------------------------------------------------------------

/**
 * Error thrown when ZIP extraction fails.
 */
export class ZipExtractionError extends Error {
	/**
	 * @param {string} message - Error message
	 * @param {string} [reason] - Reason for the failure
	 */
	constructor(message, reason) {
		super(message);
		this.name = "ZipExtractionError";
		this.reason = reason || null;
	}
}

/**
 * Validate that a file is a supported ZIP-based format.
 * @param {string} filePath - Path to the file
 * @returns {{ valid: boolean, format?: string, error?: string }}
 */
export function validateZip(filePath) {
	const ext = getExtension(filePath);

	if (!ext) {
		return {
			valid: false,
			error: `No file extension found in path: ${filePath}`,
		};
	}

	if (!ZIP_FORMATS.has(ext)) {
		return {
			valid: false,
			error: `Unsupported format: .${ext}. ZIP extraction supports: ${[...ZIP_FORMATS].sort().join(", ")}`,
		};
	}

	return { valid: true, format: ext };
}

/**
 * Get the list of file names inside a ZIP archive.
 * @param {string} filePath - Path to the ZIP file
 * @returns {Promise<string[]>} Array of file names in the archive
 */
export async function getZipFileNames(filePath) {
	try {
		const zip = new AdmZip(filePath);
		return zip.getEntries().map((entry) => entry.entryName);
	} catch (err) {
		if (err.message && err.message.toLowerCase().includes("password")) {
			throw new ZipExtractionError("Archive is password-protected", "password-protected");
		}
		throw new ZipExtractionError(`Failed to read ZIP: ${err.message}`, "extraction-failed");
	}
}

/**
 * Extract all XML content from a ZIP archive.
 * @param {string} filePath - Path to the ZIP file
 * @returns {Promise<Map<string, string>>} Map of filename to content
 */
export async function extractZipXml(filePath) {
	const result = new Map();

	try {
		const zip = new AdmZip(filePath);
		const entries = zip.getEntries();

		for (const entry of entries) {
			if (entry.isDirectory) continue;
			const content = entry.getData().toString("utf-8");
			result.set(entry.entryName, content);
		}
	} catch (err) {
		throw new ZipExtractionError(`Failed to extract ZIP: ${err.message}`, "extraction-failed");
	}

	return result;
} /**
 * Extract a specific file from a ZIP archive.
 * @param {string} filePath - Path to the ZIP file
 * @param {string} internalPath - Internal path within the ZIP (e.g., "word/document.xml")
 * @returns {Promise<string>} File content
 */
export async function extractZipFile(filePath, internalPath) {
	try {
		const zip = new AdmZip(filePath);
		const entry = zip.getEntry(internalPath);

		if (!entry) {
			throw new ZipExtractionError(`File not found in archive: ${internalPath}`, "file-not-found");
		}

		return entry.getData().toString("utf-8");
	} catch (err) {
		if (err instanceof ZipExtractionError) throw err;
		throw new ZipExtractionError(
			`Failed to extract file from ZIP: ${err.message}`,
			"extraction-failed",
		);
	}
}

/**
 * Extract a file matching a glob pattern from a ZIP archive.
 * @param {string} filePath - Path to the ZIP file
 * @param {string} pattern - Glob pattern (e.g., "ppt/slides/slide*.xml")
 * @returns {Promise<Map<string, string>>} Map of filename to content
 */
export async function extractZipGlob(filePath, pattern) {
	const result = new Map();
	const regex = patternToRegex(pattern);

	try {
		const zip = new AdmZip(filePath);
		const entries = zip.getEntries();

		for (const entry of entries) {
			if (entry.isDirectory) continue;
			if (regex.test(entry.entryName)) {
				result.set(entry.entryName, entry.getData().toString("utf-8"));
			}
		}
	} catch (err) {
		throw new ZipExtractionError(`Failed to extract from ZIP: ${err.message}`, "extraction-failed");
	}

	return result;
}

/**
 * Convert a glob pattern to a regex.
 * @param {string} pattern - Glob pattern
 * @returns {RegExp}
 */
function patternToRegex(pattern) {
	const escaped = pattern.replace(/\./g, "\\.").replace(/\*/g, ".*").replace(/\?/g, ".");
	return new RegExp(`^${escaped}$`);
} // ---------------------------------------------------------------------------
// File format validation (shared across docx, pdf, pptx, xlsx)
// ---------------------------------------------------------------------------

/**
 * Supported ZIP-based file extensions.
 */
export const ZIP_FORMATS = new Set(["docx", "pptx", "xlsx", "odt", "ods", "odp", "epub"]);

/**
 * Supported PDF file extension.
 */
export const PDF_FORMATS = new Set(["pdf"]);

/**
 * All supported file extensions.
 */
export const SUPPORTED_FORMATS = new Set([...ZIP_FORMATS, ...PDF_FORMATS]);

/**
 * ZIP-based formats that use shared XML extraction.
 */
export const ZIP_XML_FORMATS = new Set(["docx", "pptx", "xlsx", "odt", "ods", "odp"]);

/**
 * Internal XML paths for ZIP-based formats.
 * Maps format → array of internal XML paths to extract.
 */
export const INTERNAL_XML_PATHS = {
	docx: ["word/document.xml", "word/styles.xml", "word/numbering.xml"],
	pptx: [
		"ppt/slides/slide*.xml",
		"ppt/slideLayouts/slideLayout*.xml",
		"ppt/slideMasters/slideMaster*.xml",
		"ppt/presentation.xml",
		"ppt/presentationNotesSlides/notesSlide*.xml",
	],
	xlsx: ["xl/workbook.xml", "xl/worksheets/sheet*.xml", "xl/sharedStrings.xml"],
	odt: ["content.xml", "styles.xml"],
	ods: ["content.xml", "styles.xml"],
	odp: ["content.xml", "styles.xml", "meta.xml"],
	epub: ["OEBPS/content.opf", "OEBPS/toc.ncx"],
}; /**
 * Validate that a file path has a supported extension.
 * @param {string} filePath - Path to the file
 * @returns {{ valid: boolean, format?: string, error?: string }}
 */
export function validateFormat(filePath) {
	const ext = getExtension(filePath);

	if (!ext) {
		return {
			valid: false,
			error: `No file extension found in path: ${filePath}`,
		};
	}

	if (!SUPPORTED_FORMATS.has(ext)) {
		return {
			valid: false,
			error: `Unsupported format: .${ext}. Supported formats: ${[...SUPPORTED_FORMATS].sort().join(", ")}`,
		};
	}

	return { valid: true, format: ext };
}

/**
 * Check if a format is ZIP-based.
 * @param {string} format - File extension (lowercase)
 * @returns {boolean}
 */
export function isZipFormat(format) {
	return ZIP_FORMATS.has(format);
}

/**
 * Check if a format uses shared XML extraction.
 * @param {string} format - File extension (lowercase)
 * @returns {boolean}
 */
export function usesXmlExtraction(format) {
	return ZIP_XML_FORMATS.has(format);
}

/**
 * Get the internal XML paths for a ZIP-based format.
 * @param {string} format - File extension (lowercase)
 * @returns {string[] | null} Array of internal paths or null if not a ZIP format
 */
export function getInternalPaths(format) {
	return INTERNAL_XML_PATHS[format] || null;
}

/**
 * Extract the file extension from a path.
 * @param {string} filePath - File path
 * @returns {string | null} Lowercase extension or null
 */
export function getExtension(filePath) {
	const basename = filePath.split("/").pop() || filePath.split("\\").pop() || "";
	const dotIndex = basename.lastIndexOf(".");
	if (dotIndex <= 0) return null;
	return basename.slice(dotIndex + 1).toLowerCase();
}
