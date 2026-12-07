import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { detectSearchBackend, searchImpl } from "../../../src/tools/web/search.js";
import { webImpl } from "../../../src/tools/web/index.js";

describe("detectSearchBackend", () => {
	it("returns duckduckgo when no config is provided", () => {
		assert.strictEqual(detectSearchBackend({}), "duckduckgo");
	});

	it("returns duckduckgo when no search config is provided", () => {
		assert.strictEqual(detectSearchBackend({ search: {} }), "duckduckgo");
	});

	it("returns custom when custom.url is set", () => {
		assert.strictEqual(
			detectSearchBackend({ search: { custom: { url: "https://example.com/search" } } }),
			"custom",
		);
	});

	it("returns bing when bing.apiKey is set", () => {
		assert.strictEqual(detectSearchBackend({ search: { bing: { apiKey: "test-key" } } }), "bing");
	});

	it("returns searxng when searxng.url is set", () => {
		assert.strictEqual(
			detectSearchBackend({ search: { searxng: { url: "https://searxng.example.com" } } }),
			"searxng",
		);
	});

	it("returns tavily when tavily.apiKey is set", () => {
		assert.strictEqual(
			detectSearchBackend({ search: { tavily: { apiKey: "test-key" } } }),
			"tavily",
		);
	});
});

describe("searchImpl", () => {
	it("returns an error for an empty query", async () => {
		const result = await searchImpl({ query: "" });
		assert.strictEqual(typeof result, "object");
		assert.strictEqual(result.ok, false);
		assert.match(result.error, /Query is required/);
	});

	it("returns an error when the query is not a string", async () => {
		const result = await searchImpl({ query: 123 });
		assert.strictEqual(typeof result, "object");
		assert.strictEqual(result.ok, false);
		assert.match(result.error, /Query is required/);
	});

	it("routes to tavily when tavily.apiKey is set and returns normalized results", async () => {
		let capturedUrl;
		let capturedInit;
		const fetchMock = mock.method(globalThis, "fetch", async (url, init) => {
			capturedUrl = url;
			capturedInit = init;
			return {
				ok: true,
				status: 200,
				json: async () => ({
					results: [{ title: "Tavily Result", url: "https://example.com", content: "A snippet" }],
				}),
			};
		});
		try {
			const result = await searchImpl(
				{ query: "test", limit: 5 },
				{ search: { tavily: { apiKey: "test-key" } } },
			);
			assert.strictEqual(typeof result, "object");
			assert.strictEqual(result.ok, true);
			assert.strictEqual(result.backend, "tavily");
			assert.strictEqual(capturedUrl, "https://api.tavily.com/search");
			assert.strictEqual(capturedInit.method, "POST");
			assert.strictEqual(capturedInit.headers.Authorization, "Bearer test-key");
			assert.strictEqual(result.results[0].description, "A snippet");
		} finally {
			fetchMock.mock.restore();
		}
	});

	it("returns an error for invalid custom search headers", async () => {
		const fetchMock = mock.method(globalThis, "fetch", async () => ({
			ok: true,
			status: 200,
			json: async () => ({ results: [] }),
		}));
		try {
			const result = await searchImpl(
				{ query: "test", limit: 5 },
				{ search: { custom: { url: "https://example.com/search", headers: "{ not json" } } },
			);
			assert.strictEqual(result.ok, false);
			assert.match(result.error, /headers must be valid JSON/);
		} finally {
			fetchMock.mock.restore();
		}
	});

	it("dispatches a browse action to browserImpl, passing the action through", async () => {
		// A disallowed URL is rejected by browserImpl's navigate branch before any
		// browser is launched, so this proves the action reached browserImpl intact.
		const result = await webImpl({ action: "navigate", url: "file:///etc/passwd" });
		assert.strictEqual(result.ok, false);
		assert.match(result.error, /URL rejected/);
	});

	it("rejects an unknown action with a structured error", async () => {
		const result = await webImpl({ action: "bogus" });
		assert.strictEqual(result.ok, false);
		assert.match(result.error, /Invalid action: bogus/);
	});

	it("passes duckduckgo config params to the search URL", async () => {
		let capturedUrl;
		const fetchMock = mock.method(globalThis, "fetch", async (url) => {
			capturedUrl = url;
			return {
				ok: true,
				status: 200,
				text: async () =>
					'<a rel="nofollow" class="result__a" href="https://example.com">Example</a><a class="result__snippet" href="https://example.com">A description</a>',
			};
		});
		try {
			const result = await searchImpl(
				{ query: "test", limit: 5 },
				{
					search: {
						duckduckgo: {
							region: "ca-en",
							safeSearch: "2",
							time: "w",
							baseUrl: "https://html.duckduckgo.com/html/",
						},
					},
				},
			);
			assert.strictEqual(typeof result, "object");
			assert.strictEqual(result.ok, true);
			assert.strictEqual(result.backend, "duckduckgo");
			assert.strictEqual(capturedUrl.searchParams.get("kl"), "ca-en");
			assert.strictEqual(capturedUrl.searchParams.get("safe"), "2");
			assert.strictEqual(capturedUrl.searchParams.get("df"), "w");
		} finally {
			fetchMock.mock.restore();
		}
	});
});
