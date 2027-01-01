import { readdir, readFile, stat } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { execFile } from "node:child_process";
import { resolvePath } from "../sandbox/pathResolver.js";

const SKIPPED_DIRS = new Set([".git", "node_modules", ".next", "dist", "coverage"]);
const MAX_ENTRIES = 1000;
const MAX_FILE_SIZE = 1024 * 1024; // 1MB

/**
 * Recursively list files in a directory, respecting skip rules and entry cap.
 * @param {string} dirPath - Absolute directory path
 * @param {string} rootPath - Sandbox root for relative paths
 * @param {number} [count] - Running entry count (mutable reference via object)
 * @returns {Promise<Array<{path: string, type: string, size?: number}>>}
 */
async function listRecursive(dirPath, rootPath, count = { n: 0 }) {
	const entries = [];
	let items;
	try {
		items = await readdir(dirPath, { withFileTypes: true });
	} catch {
		return entries;
	}

	for (const item of items) {
		if (count.n >= MAX_ENTRIES) break;
		if (SKIPPED_DIRS.has(item.name)) continue;

		const fullPath = join(dirPath, item.name);
		const relPath = relative(rootPath, fullPath);

		if (item.isDirectory()) {
			entries.push({ path: relPath + "/", type: "directory" });
			count.n++;
			const children = await listRecursive(fullPath, rootPath, count);
			entries.push(...children);
		} else {
			let size;
			try {
				const info = await stat(fullPath);
				size = info.size;
			} catch {
				size = 0;
			}
			entries.push({ path: relPath, type: "file", size });
			count.n++;
		}
	}
	return entries;
}

/**
 * Detect MIME type from file extension.
 * @param {string} filePath - File path
 * @returns {string} MIME type
 */
function detectMime(filePath) {
	const ext = filePath.split(".").pop()?.toLowerCase() ?? "";
	const mimeMap = {
		js: "text/javascript",
		mjs: "text/javascript",
		ts: "text/typescript",
		json: "application/json",
		html: "text/html",
		css: "text/css",
		md: "text/markdown",
		yaml: "text/yaml",
		yml: "text/yaml",
		txt: "text/plain",
		py: "text/x-python",
		rb: "text/x-ruby",
		go: "text/x-go",
		rs: "text/x-rust",
		java: "text/x-java",
		c: "text/x-c",
		cpp: "text/x-c++",
		h: "text/x-c",
		sh: "text/x-shellscript",
		xml: "text/xml",
		svg: "image/svg+xml",
		png: "image/png",
		jpg: "image/jpeg",
		jpeg: "image/jpeg",
		gif: "image/gif",
	};
	return mimeMap[ext] ?? "text/plain";
}

/**
 * Validate a relative path against sandbox allowed paths.
 * @param {string} relPath - Relative path from the request
 * @param {string} sandboxRoot - Absolute sandbox root
 * @param {string[]} allowedPaths - Sandbox allowed paths
 * @returns {{ valid: boolean, absPath?: string }}
 */
function validateSandboxPath(relPath, sandboxRoot, allowedPaths) {
	// Reject absolute paths and directory traversal
	if (relPath.startsWith("/") || relPath.includes("\0")) {
		return { valid: false };
	}
	const absPath = resolve(sandboxRoot, relPath);
	const result = resolvePath(absPath, allowedPaths);
	if (!result.allowed) return { valid: false };
	return { valid: true, absPath: result.realPath || absPath };
}

/**
 * Register the sandbox API routes on a woodland app.
 *
 * Three discrete GET routes: `/api/sandbox/files`, `/api/sandbox/file`, and
 * `/api/sandbox/diff`. woodland answers anything else on those paths with 405
 * and unknown `/api/sandbox/*` paths with 404.
 * @param {Object} app - The woodland application instance.
 * @param {Object} opts
 * @param {string} opts.sandboxRoot - Absolute path to the sandbox workspace root
 * @param {string[]} opts.allowedPaths - Sandbox allowed paths for validation
 * @returns {void}
 */
export function registerSandboxRoutes(app, { sandboxRoot, allowedPaths }) {
	/**
	 * Handle GET /api/sandbox/files
	 */
	app.get("/api/sandbox/files", async (req, res) => {
		try {
			const entries = await listRecursive(sandboxRoot, sandboxRoot);
			res.status(200).json(entries);
		} catch {
			res.status(500).json({ error: "Internal server error" });
		}
	});

	/**
	 * Handle GET /api/sandbox/file?path=<relative>
	 */
	app.get("/api/sandbox/file", async (req, res) => {
		const relPath = req.parsed.searchParams.get("path");
		if (!relPath) {
			res.status(400).json({ error: "Missing 'path' parameter" });
			return;
		}

		const validation = validateSandboxPath(relPath, sandboxRoot, allowedPaths);
		if (!validation.valid) {
			res.status(403).json({ error: "Access denied" });
			return;
		}

		try {
			const info = await stat(validation.absPath);
			if (info.isDirectory()) {
				res.status(400).json({ error: "Path is a directory" });
				return;
			}
			if (info.size > MAX_FILE_SIZE) {
				res.status(413).json({ error: "File too large" });
				return;
			}
			const content = await readFile(validation.absPath, "utf-8");
			const mime = detectMime(validation.absPath);
			res.status(200).json({ path: relPath, content, mime, size: info.size });
		} catch (err) {
			if (err.code === "ENOENT") {
				res.status(404).json({ error: "File not found" });
			} else {
				res.status(500).json({ error: "Internal server error" });
			}
		}
	});

	/**
	 * Handle GET /api/sandbox/diff?path=<relative>
	 */
	app.get("/api/sandbox/diff", async (req, res) => {
		const relPath = req.parsed.searchParams.get("path");
		if (!relPath) {
			res.status(400).json({ error: "Missing 'path' parameter" });
			return;
		}

		const validation = validateSandboxPath(relPath, sandboxRoot, allowedPaths);
		if (!validation.valid) {
			res.status(403).json({ error: "Access denied" });
			return;
		}

		try {
			const { stdout } = await new Promise((resolve, reject) => {
				execFile(
					"git",
					["diff", "HEAD", "--", validation.absPath],
					{ cwd: sandboxRoot, timeout: 10000, maxBuffer: 5 * 1024 * 1024 },
					(err, stdout) => {
						// git diff exits 1 when there are differences — not an error
						if (err && err.code !== 1) reject(err);
						else resolve({ stdout: stdout || "" });
					},
				);
			});
			res.status(200).send(stdout, 200, { "Content-Type": "text/plain; charset=utf-8" });
		} catch {
			// If git is not available or the repo doesn't exist, return empty diff
			res.status(200).send("", 200, { "Content-Type": "text/plain; charset=utf-8" });
		}
	});
}
