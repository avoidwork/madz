import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { createServer } from "node:http";
import { request } from "node:http";
import { mkdtemp, writeFile, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createSandboxApi } from "../../../src/web/sandboxApi.js";

/**
 * Make an HTTP request to the server and return the response.
 * @param {number} port - Server port.
 * @param {string} method - HTTP method.
 * @param {string} path - Request path.
 * @returns {Promise<{status: number, body: string}>}
 */
function httpReq(port, method, path) {
	return new Promise((resolve, reject) => {
		const req = request(
			{ hostname: "127.0.0.1", port, method, path },
			(res) => {
				const chunks = [];
				res.on("data", (chunk) => chunks.push(chunk));
				res.on("end", () =>
					resolve({
						status: res.statusCode,
						body: Buffer.concat(chunks).toString(),
					}),
				);
			},
		);
		req.on("error", reject);
		req.end();
	});
}

describe("sandboxApi", () => {
	let server;
	let port;
	let sandboxDir;

	beforeEach(async () => {
		sandboxDir = await mkdtemp(join(tmpdir(), "madz-sandbox-test-"));
		// Create test files
		await mkdir(join(sandboxDir, "src"), { recursive: true });
		await writeFile(join(sandboxDir, "src", "index.js"), "console.log('hello');\n");
		await writeFile(join(sandboxDir, "README.md"), "# Test\n");
		await mkdir(join(sandboxDir, "node_modules"), { recursive: true });
		await writeFile(join(sandboxDir, "node_modules", "pkg.js"), "// dep\n");

		const handler = createSandboxApi({
			sandboxRoot: sandboxDir,
			allowedPaths: [sandboxDir],
		});

		server = createServer((req, res) => {
			if (!handler(req, res)) {
				res.writeHead(404);
				res.end("Not found");
			}
		});

		await new Promise((resolve) => {
			server.listen(0, "127.0.0.1", () => {
				port = server.address().port;
				resolve();
			});
		});
	});

	afterEach(async () => {
		await new Promise((resolve) => server.close(resolve));
		await rm(sandboxDir, { recursive: true, force: true });
	});

	describe("GET /api/sandbox/files", () => {
		it("returns a JSON file listing", async () => {
			const { status, body } = await httpReq(port, "GET", "/api/sandbox/files");
			assert.strictEqual(status, 200);
			const entries = JSON.parse(body);
			assert.ok(Array.isArray(entries));
			const paths = entries.map((e) => e.path);
			assert.ok(paths.includes("src/index.js"));
			assert.ok(paths.includes("README.md"));
		});

		it("excludes node_modules", async () => {
			const { body } = await httpReq(port, "GET", "/api/sandbox/files");
			const entries = JSON.parse(body);
			const paths = entries.map((e) => e.path);
			assert.ok(!paths.some((p) => p.includes("node_modules")));
		});
	});

	describe("GET /api/sandbox/file", () => {
		it("returns file content for a valid path", async () => {
			const { status, body } = await httpReq(
				port,
				"GET",
				"/api/sandbox/file?path=src/index.js",
			);
			assert.strictEqual(status, 200);
			const data = JSON.parse(body);
			assert.strictEqual(data.content, "console.log('hello');\n");
			assert.strictEqual(data.path, "src/index.js");
		});

		it("returns 404 for non-existent file", async () => {
			const { status } = await httpReq(
				port,
				"GET",
				"/api/sandbox/file?path=nope.js",
			);
			assert.strictEqual(status, 404);
		});

		it("returns 403 for path traversal", async () => {
			const { status } = await httpReq(
				port,
				"GET",
				"/api/sandbox/file?path=../../../etc/passwd",
			);
			assert.strictEqual(status, 403);
		});

		it("returns 400 when path parameter is missing", async () => {
			const { status } = await httpReq(port, "GET", "/api/sandbox/file");
			assert.strictEqual(status, 400);
		});
	});

	describe("GET /api/sandbox/diff", () => {
		it("returns 403 for path traversal", async () => {
			const { status } = await httpReq(
				port,
				"GET",
				"/api/sandbox/diff?path=../../etc/passwd",
			);
			assert.strictEqual(status, 403);
		});

		it("returns 400 when path parameter is missing", async () => {
			const { status } = await httpReq(port, "GET", "/api/sandbox/diff");
			assert.strictEqual(status, 400);
		});
	});

	describe("method validation", () => {
		it("returns 405 for POST requests", async () => {
			return new Promise((resolve, reject) => {
				const req = request(
					{ hostname: "127.0.0.1", port, method: "POST", path: "/api/sandbox/files" },
					(res) => {
						assert.strictEqual(res.statusCode, 405);
						res.on("data", () => {});
						res.on("end", resolve);
					},
				);
				req.on("error", reject);
				req.end();
			});
		});
	});

	describe("unknown routes", () => {
		it("returns 404 for unknown sandbox API paths", async () => {
			const { status } = await httpReq(port, "GET", "/api/sandbox/unknown");
			assert.strictEqual(status, 404);
		});
	});
});