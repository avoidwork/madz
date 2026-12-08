import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeApiRequest as rawMakeApiRequest, apiImpl } from "../../src/tools/api/index.js";
import { ApiSchema } from "../../src/config/schemas/api.js";

// No rate limiting in tests.
const makeApiRequest = (url, options = {}) => rawMakeApiRequest(url, { rateLimit: 0, ...options });

describe("api integration tests", () => {
	let origFetch;

	before(() => {
		origFetch = globalThis.fetch;
	});

	after(() => {
		globalThis.fetch = origFetch;
	});

	function mockFetch(resp) {
		globalThis.fetch = async (_url, _opts) => resp;
	}

	it("makes a GET request", async () => {
		mockFetch({
			ok: true,
			status: 200,
			headers: new Map([["content-type", "application/json"]]),
			text: async () => JSON.stringify({ message: "GET response", path: "/test" }),
		});
		const result = await makeApiRequest("https://example.com/test", { method: "GET" });
		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.status, 200);
		assert.strictEqual(result.body, JSON.stringify({ message: "GET response", path: "/test" }));
	});

	it("makes a POST request with body", async () => {
		mockFetch({
			ok: true,
			status: 200,
			headers: new Map([["content-type", "application/json"]]),
			text: async () => JSON.stringify({ message: "POST response", received: '{"key":"value"}' }),
		});
		const result = await makeApiRequest("https://example.com/test", {
			method: "POST",
			body: { key: "value" },
		});
		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.status, 200);
		assert.ok(result.body.includes("key"));
		assert.ok(result.body.includes("value"));
	});

	it("makes a PUT request with body", async () => {
		mockFetch({
			ok: true,
			status: 200,
			headers: new Map([["content-type", "application/json"]]),
			text: async () => JSON.stringify({ message: "PUT response", received: '{"key":"updated"}' }),
		});
		const result = await makeApiRequest("https://example.com/test", {
			method: "PUT",
			body: { key: "updated" },
		});
		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.status, 200);
		assert.ok(result.body.includes("key"));
		assert.ok(result.body.includes("updated"));
	});

	it("makes a DELETE request", async () => {
		mockFetch({
			ok: true,
			status: 200,
			headers: new Map([["content-type", "application/json"]]),
			text: async () => JSON.stringify({ message: "DELETE response" }),
		});
		const result = await makeApiRequest("https://example.com/test", { method: "DELETE" });
		assert.strictEqual(result.ok, true);
		assert.strictEqual(result.status, 200);
		assert.strictEqual(result.body, JSON.stringify({ message: "DELETE response" }));
	});

	it("strips sensitive headers from response", async () => {
		const headers = new Map([
			["content-type", "application/json"],
			["x-test-header", "test-value"],
			["set-cookie", "session=abc"],
			["www-authenticate", "Bearer"],
		]);
		mockFetch({
			ok: true,
			status: 200,
			headers,
			text: async () => JSON.stringify({ ok: true }),
		});
		const result = await makeApiRequest("https://example.com/test", { method: "GET" });
		assert.strictEqual(result.ok, true);
		assert.ok(result.headers);
		assert.strictEqual(result.headers["x-test-header"], "test-value");
		assert.strictEqual(result.headers["set-cookie"], undefined);
		assert.strictEqual(result.headers["www-authenticate"], undefined);
	});

	it("handles 404 responses", async () => {
		mockFetch({
			ok: false,
			status: 404,
			headers: new Map([["content-type", "application/json"]]),
			text: async () => JSON.stringify({ error: "Not found" }),
		});
		const result = await makeApiRequest("https://example.com/nonexistent", { method: "GET" });
		assert.strictEqual(result.ok, false);
		assert.strictEqual(result.status, 404);
		assert.strictEqual(result.body, JSON.stringify({ error: "Not found" }));
	});

	it("downloads a response body to disk", async () => {
		const dir = mkdtempSync(join(tmpdir(), "api-int-dl-"));
		const out = join(dir, "out.bin");
		try {
			const bytes = new Uint8Array([9, 8, 7, 6]);
			mockFetch({
				ok: true,
				status: 200,
				headers: new Map([["content-type", "application/octet-stream"]]),
				body: new ReadableStream({
					start(controller) {
						controller.enqueue(bytes);
						controller.close();
					},
				}),
			});
			const result = await makeApiRequest("https://example.com/download", {
				method: "GET",
				download: out,
				allowedPaths: [dir],
			});
			assert.strictEqual(result.ok, true);
			assert.strictEqual(result.path, out);
			assert.deepStrictEqual([...readFileSync(out)], [...bytes]);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it("uploads a local file as multipart/form-data", async () => {
		const dir = mkdtempSync(join(tmpdir(), "api-int-up-"));
		const src = join(dir, "in.bin");
		writeFileSync(src, Buffer.from([1, 2, 3]));
		try {
			mockFetch({
				ok: true,
				status: 200,
				headers: new Map([["content-type", "application/json"]]),
				text: async () => JSON.stringify({ ok: true }),
			});
			const result = await makeApiRequest("https://example.com/upload", {
				method: "POST",
				file: src,
				allowedPaths: [dir],
			});
			assert.strictEqual(result.ok, true);
			assert.strictEqual(result.status, 200);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});

describe("api RTE late injection integration", () => {
	it("sends a request without an Authorization header when the flag is enabled", async () => {
		const configModule = await import("../../src/config/config.js");
		configModule._setResolvedConfig({ rteLateInjection: true });
		const policy = ApiSchema.parse({
			credentials: { github: { type: "bearer", tokenEnv: "GH_TOKEN" } },
		});
		let captured;
		const origFetch = globalThis.fetch;
		globalThis.fetch = async (_url, init) => {
			captured = init;
			return new Response("{}", { status: 200 });
		};
		try {
			const result = await apiImpl(
				{ url: "https://api.github.com/user", credential: "github" },
				policy,
				{ env: {} },
			);
			assert.strictEqual(result.ok, true);
			const headers = captured?.headers;
			const headerObj = headers instanceof Headers ? headers : new Headers(headers);
			assert.strictEqual(headerObj.get("Authorization"), null);
		} finally {
			configModule._setResolvedConfig(null);
			globalThis.fetch = origFetch;
		}
	});
});
