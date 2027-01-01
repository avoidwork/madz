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
 * Create the sandbox API request handler.
 * @param {Object} opts
 * @param {string} opts.sandboxRoot - Absolute path to the sandbox workspace root
 * @param {string[]} opts.allowedPaths - Sandbox allowed paths for validation
 * @returns {Function} Request handler `(req, res) => void`
 */
export function createSandboxApi({ sandboxRoot, allowedPaths }) {
	/**
	 * Handle GET /api/sandbox/files
	 */
	async function handleFileList(req, res) {
		try {
			const entries = await listRecursive(sandboxRoot, sandboxRoot);
			res.writeHead(200, { "Content-Type": "application/json" });
			res.end(JSON.stringify(entries));
		} catch {
			res.writeHead(500, { "Content-Type": "application/json" });
			res.end(JSON.stringify({ error: "Internal server error" }));
		}
	}

	/**
	 * Handle GET /api/sandbox/file?path=<relative>
	 */
	async function handleFileContent(req, res, url) {
		const relPath = url.searchParams.get("path");
		if (!relPath) {
			res.writeHead(400, { "Content-Type": "application/json" });
			res.end(JSON.stringify({ error: "Missing 'path' parameter" }));
			return;
		}

		const validation = validateSandboxPath(relPath, sandboxRoot, allowedPaths);
		if (!validation.valid) {
			res.writeHead(403, { "Content-Type": "application/json" });
			res.end(JSON.stringify({ error: "Access denied" }));
			return;
		}

		try {
			const info = await stat(validation.absPath);
			if (info.isDirectory()) {
				res.writeHead(400, { "Content-Type": "application/json" });
				res.end(JSON.stringify({ error: "Path is a directory" }));
				return;
			}
			if (info.size > MAX_FILE_SIZE) {
				res.writeHead(413, { "Content-Type": "application/json" });
				res.end(JSON.stringify({ error: "File too large" }));
				return;
			}
			const content = await readFile(validation.absPath, "utf-8");
			const mime = detectMime(validation.absPath);
			res.writeHead(200, { "Content-Type": "application/json" });
			res.end(JSON.stringify({ path: relPath, content, mime, size: info.size }));
		} catch (err) {
			if (err.code === "ENOENT") {
				res.writeHead(404, { "Content-Type": "application/json" });
				res.end(JSON.stringify({ error: "File not found" }));
			} else {
				res.writeHead(500, { "Content-Type": "application/json" });
				res.end(JSON.stringify({ error: "Internal server error" }));
			}
		}
	}

	/**
	 * Handle GET /api/sandbox/diff?path=<relative>
	 */
	async function handleFileDiff(req, res, url) {
		const relPath = url.searchParams.get("path");
		if (!relPath) {
			res.writeHead(400, { "Content-Type": "application/json" });
			res.end(JSON.stringify({ error: "Missing 'path' parameter" }));
			return;
		}

		const validation = validateSandboxPath(relPath, sandboxRoot, allowedPaths);
		if (!validation.valid) {
			res.writeHead(403, { "Content-Type": "application/json" });
			res.end(JSON.stringify({ error: "Access denied" }));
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
			res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
			res.end(stdout);
		} catch {
			// If git is not available or the repo doesn't exist, return empty diff
			res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
			res.end("");
		}
	}

	/**
	 * Main request handler — routes sandbox API requests.
	 * @param {import("node:http").IncomingMessage} req
	 * @param {import("node:http").ServerResponse} res
	 * @returns {boolean} True if the request was handled
	 */
	return function handleSandboxRequest(req, res) {
		const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
		const pathname = url.pathname;

		if (!pathname.startsWith("/api/sandbox/")) return false;

		if (req.method !== "GET") {
			res.writeHead(405, { "Content-Type": "application/json" });
			res.end(JSON.stringify({ error: "Method not allowed" }));
			return true;
		}

		if (pathname === "/api/sandbox/files") {
			handleFileList(req, res);
		} else if (pathname === "/api/sandbox/file") {
			handleFileContent(req, res, url);
		} else if (pathname === "/api/sandbox/diff") {
			handleFileDiff(req, res, url);
		} else {
			res.writeHead(404, { "Content-Type": "application/json" });
			res.end(JSON.stringify({ error: "Not found" }));
		}
		return true;
	};
}
