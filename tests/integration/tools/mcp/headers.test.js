import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { buildToolConfig } from "../../../../src/tools/index.js";

/**
 * Integration tests for custom HTTP headers on the `mcp` tool.
 *
 * These verify that header names derived from `MCP_<SERVER>_HEADERS_<HEADER>`
 * environment variables are normalized (underscore-to-hyphen) and validated
 * before being passed to the MCP adapter, so the transport sends the correct
 * HTTP header name on outbound requests.
 */

describe("mcp tool custom headers (integration)", () => {
	let tools;
	let adapter;

	before(async () => {
		const config = {
			appPath: process.cwd(),
			mcp: {
				"madz-http": {
					transport: "http",
					url: "https://example.com/mcp",
					headers: {
						X_API_KEY: "secret",
						"X-Api-Key": "already-hyphenated",
						AUTHORIZATION: "Bearer tok",
					},
					agents: ["coding"],
				},
			},
		};

		tools = await buildToolConfig({
			permissions: ["filesystem:read", "filesystem:write", "network:outbound"],
			maxReadSize: 1024 * 1024,
			config,
		});

		adapter = tools.mcpAdapters?.find((a) => a.config?.servers?.["madz-http"]);
	});

	after(async () => {
		if (tools?.mcpAdapters) {
			for (const a of tools.mcpAdapters) {
				await a.close();
			}
		}
	});

	it("normalizes env-var-derived header names to hyphenated HTTP header names", () => {
		assert.ok(adapter, "should construct an adapter for the http server");
		const connection = adapter.config.servers["madz-http"];
		assert.ok(connection.headers, "adapter connection should include headers");
		assert.strictEqual(connection.headers["X-API-KEY"], "secret");
		assert.strictEqual(connection.headers.AUTHORIZATION, "Bearer tok");
	});

	it("preserves existing hyphenated YAML-configured headers unchanged", () => {
		const connection = adapter.config.servers["madz-http"];
		assert.strictEqual(connection.headers["X-Api-Key"], "already-hyphenated");
	});
});
