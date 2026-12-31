import { mkdir, writeFile, stat } from "node:fs/promises";
import { dirname, join, normalize, resolve, sep } from "node:path";
import { resolvePath } from "./pathResolver.js";

/** Default maximum file size for transfers (10 MB). */
const DEFAULT_MAX_FILE_SIZE = 10 * 1024 * 1024;

/**
 * Error thrown when a file transfer operation is rejected.
 */
export class FileTransferError extends Error {
	/**
	 * @param {string} message - Human-readable error description
	 * @param {string} [code] - Machine-readable error code
	 */
	constructor(message, code = "TRANSFER_ERROR") {
		super(message);
		this.name = "FileTransferError";
		this.code = code;
	}
}

/**
 * Validate a sandbox-relative path for traversal attacks.
 * Rejects absolute paths, null bytes, and paths that resolve outside the base.
 * @param {string} filePath - The path to validate
 * @param {string} basePath - The base directory to validate against
 * @returns {string} The normalized relative path
 * @throws {FileTransferError} If the path is invalid or attempts traversal
 */
export function validateTransferPath(filePath, basePath) {
	if (typeof filePath !== "string" || filePath.length === 0) {
		throw new FileTransferError("File path must be a non-empty string", "INVALID_PATH");
	}
	if (filePath.includes("\0")) {
		throw new FileTransferError("File path contains null bytes", "INVALID_PATH");
	}
	if (filePath.startsWith("/") || /^[a-zA-Z]:/.test(filePath)) {
		throw new FileTransferError(
			`Absolute path not allowed in transfer: ${filePath}`,
			"PATH_TRAVERSAL",
		);
	}

	const normalized = normalize(filePath);
	if (normalized.startsWith("..") || normalized.includes(`..${sep}`)) {
		throw new FileTransferError(`Path traversal detected: ${filePath}`, "PATH_TRAVERSAL");
	}

	const resolved = resolve(join(basePath, normalized));
	const resolvedBase = resolve(basePath);
	if (!resolved.startsWith(resolvedBase + sep) && resolved !== resolvedBase) {
		throw new FileTransferError(`Path traversal detected: ${filePath}`, "PATH_TRAVERSAL");
	}

	return normalized;
}

/**
 * Validate file size against the configured limit.
 * @param {number} size - File size in bytes
 * @param {number} maxSize - Maximum allowed size
 * @param {string} filePath - File path for error messages
 * @throws {FileTransferError} If size exceeds limit
 */
export function validateFileSize(size, maxSize, filePath) {
	if (size > maxSize) {
		throw new FileTransferError(
			`File exceeds size limit: ${filePath} (${size} > ${maxSize} bytes)`,
			"SIZE_LIMIT",
		);
	}
}

/**
 * Validate a batch of file paths against the sandbox allowed paths.
 * @param {string[]} paths - Paths to validate
 * @param {string[]} allowedPaths - Sandbox allowed path rules
 * @throws {FileTransferError} If any path is outside sandbox scope
 */
export function validatePathsInSandbox(paths, allowedPaths) {
	for (const p of paths) {
		const { allowed } = resolvePath(p, allowedPaths);
		if (!allowed) {
			throw new FileTransferError(`Path outside sandbox scope: ${p}`, "PATH_DENIED");
		}
	}
}

/**
 * Resolve file content from various input formats.
 * Accepts Buffer, Uint8Array, string, or a descriptor object with
 * `content` (Buffer/string) or `localPath` (host filesystem path).
 * @param {Buffer|Uint8Array|string|{content?: Buffer|Uint8Array|string, localPath?: string}} input
 * @param {number} maxSize - Maximum file size in bytes
 * @returns {Promise<Buffer>} Resolved file content
 */
export async function resolveFileContent(input, maxSize) {
	if (Buffer.isBuffer(input) || input instanceof Uint8Array) {
		validateFileSize(input.byteLength, maxSize, "<inline>");
		return Buffer.from(input);
	}

	if (typeof input === "string") {
		const buf = Buffer.from(input, "utf-8");
		validateFileSize(buf.byteLength, maxSize, "<inline>");
		return buf;
	}

	if (input && typeof input === "object") {
		if (input.localPath) {
			const { readFile: rf } = await import("node:fs/promises");
			const fileStat = await stat(input.localPath);
			validateFileSize(fileStat.size, maxSize, input.localPath);
			return rf(input.localPath);
		}
		if (input.content !== undefined) {
			return resolveFileContent(input.content, maxSize);
		}
	}

	throw new FileTransferError(
		"Invalid file content: expected Buffer, string, or {content|localPath}",
		"INVALID_CONTENT",
	);
}

/**
 * Upload files into a sandbox filesystem.
 *
 * Accepts a map of sandbox-relative paths to file content (Buffer, string,
 * or descriptor with `content`/`localPath`). Validates all paths against
 * traversal and size limits before writing.
 *
 * @param {Record<string, Buffer|Uint8Array|string|{content?: Buffer|string, localPath?: string}>} files
 *   Map of sandbox-relative path to file content
 * @param {object} options
 * @param {string} options.sandboxRoot - Absolute path to the sandbox root directory
 * @param {number} [options.maxFileSize] - Maximum file size in bytes (default: 10 MB)
 * @param {string[]} [options.allowedPaths] - Sandbox allowed path rules for validation
 * @param {function} [options.onProgress] - Optional progress callback `(path, bytesWritten)`
 * @returns {Promise<{uploaded: string[], bytesWritten: number}>}
 */
export async function uploadFiles(files, options) {
	const { sandboxRoot, maxFileSize = DEFAULT_MAX_FILE_SIZE, allowedPaths, onProgress } = options;

	if (!files || typeof files !== "object" || Object.keys(files).length === 0) {
		return { uploaded: [], bytesWritten: 0 };
	}

	const entries = Object.entries(files);
	const paths = entries.map(([p]) => p);

	// Validate all paths for traversal before writing anything
	for (const [filePath] of entries) {
		validateTransferPath(filePath, sandboxRoot);
	}

	// Validate against sandbox allowed paths if provided
	if (allowedPaths && allowedPaths.length > 0) {
		const absolutePaths = paths.map((p) => resolve(join(sandboxRoot, p)));
		validatePathsInSandbox(absolutePaths, allowedPaths);
	}

	const uploaded = [];
	let bytesWritten = 0;

	for (const [filePath, content] of entries) {
		const normalized = validateTransferPath(filePath, sandboxRoot);
		const absolutePath = resolve(join(sandboxRoot, normalized));
		const buf = await resolveFileContent(content, maxFileSize);

		// Ensure parent directory exists
		await mkdir(dirname(absolutePath), { recursive: true });
		await writeFile(absolutePath, buf);

		bytesWritten += buf.byteLength;
		uploaded.push(normalized);

		if (onProgress) {
			onProgress(normalized, buf.byteLength);
		}
	}

	return { uploaded, bytesWritten };
}

/**
 * Download files from a sandbox filesystem to the host.
 *
 * Reads files from the sandbox root and returns their content. Optionally
 * writes them to a host destination directory, validating the destination
 * against allowed paths.
 *
 * @param {string[]} paths - Sandbox-relative paths to download
 * @param {object} options
 * @param {string} options.sandboxRoot - Absolute path to the sandbox root directory
 * @param {string} [options.destination] - Host directory to write downloaded files
 * @param {number} [options.maxFileSize] - Maximum file size per file (default: 10 MB)
 * @param {string[]} [options.allowedPaths] - Sandbox allowed path rules for destination validation
 * @returns {Promise<Map<string, Buffer>>} Map of path to file content
 */
export async function downloadFiles(paths, options) {
	const { sandboxRoot, destination, maxFileSize = DEFAULT_MAX_FILE_SIZE, allowedPaths } = options;

	if (!paths || !Array.isArray(paths) || paths.length === 0) {
		return new Map();
	}

	// Validate all paths for traversal
	for (const filePath of paths) {
		validateTransferPath(filePath, sandboxRoot);
	}

	// Validate destination if provided
	if (destination && allowedPaths && allowedPaths.length > 0) {
		validatePathsInSandbox([destination], allowedPaths);
	}

	const results = new Map();

	for (const filePath of paths) {
		const normalized = validateTransferPath(filePath, sandboxRoot);
		const absolutePath = resolve(join(sandboxRoot, normalized));

		const fileStat = await stat(absolutePath);
		validateFileSize(fileStat.size, maxFileSize, filePath);

		const { readFile: rf } = await import("node:fs/promises");
		const content = await rf(absolutePath);
		results.set(normalized, content);

		// Write to destination if specified
		if (destination) {
			const destPath = resolve(join(destination, normalized));
			await mkdir(dirname(destPath), { recursive: true });
			await writeFile(destPath, content);
		}
	}

	return results;
}

/**
 * Create a file transfer handler bound to a specific sandbox configuration.
 * Returns an object with `upload` and `download` methods that use the
 * configured defaults.
 *
 * @param {object} config
 * @param {string} config.sandboxRoot - Absolute path to the sandbox root
 * @param {number} [config.maxFileSize] - Maximum file size per transfer
 * @param {string[]} [config.allowedPaths] - Sandbox allowed path rules
 * @param {Record<string, string>} [config.pathMappings] - Default upload/download path mappings
 *   (host path → sandbox path)
 * @returns {{ upload: function, download: function, mappings: Record<string, string> }}
 */
export function createFileTransfer(config) {
	const {
		sandboxRoot,
		maxFileSize = DEFAULT_MAX_FILE_SIZE,
		allowedPaths = [],
		pathMappings = {},
	} = config;

	/**
	 * Upload files using configured defaults.
	 * @param {Record<string, Buffer|Uint8Array|string|{content?: Buffer|string, localPath?: string}>} files
	 * @param {object} [opts] - Override options
	 * @returns {Promise<{uploaded: string[], bytesWritten: number}>}
	 */
	async function upload(files, opts = {}) {
		return uploadFiles(files, {
			sandboxRoot,
			maxFileSize: opts.maxFileSize ?? maxFileSize,
			allowedPaths: opts.allowedPaths ?? allowedPaths,
			onProgress: opts.onProgress,
		});
	}

	/**
	 * Download files using configured defaults.
	 * @param {string[]} paths
	 * @param {object} [opts] - Override options
	 * @returns {Promise<Map<string, Buffer>>}
	 */
	async function download(paths, opts = {}) {
		return downloadFiles(paths, {
			sandboxRoot,
			destination: opts.destination,
			maxFileSize: opts.maxFileSize ?? maxFileSize,
			allowedPaths: opts.allowedPaths ?? allowedPaths,
		});
	}

	return { upload, download, mappings: pathMappings };
}
