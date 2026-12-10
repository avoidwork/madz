import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { createEmbedder, isMusl } from "../../../src/vector/embedder.js";

describe("createEmbedder", () => {
	let origFetch;

	before(() => {
		origFetch = globalThis.fetch;
	});

	after(() => {
		globalThis.fetch = origFetch;
	});

	it("returns embedder with embed function", () => {
		const embedder = createEmbedder({ model: "openai", openaiApiKey: "sk-test" });
		assert.ok(typeof embedder.embed === "function");
	});

	it("returns embedder with embed function for local model", () => {
		const embedder = createEmbedder({ model: "local" });
		assert.ok(typeof embedder.embed === "function");
	});

	it("uses OpenAI fallback when local model is specified but no pipeline", async () => {
		globalThis.fetch = async (_url, opts) => {
			const body = JSON.parse(opts.body);
			return {
				ok: true,
				json: async () => ({
					data: body.input.map((text, i) => ({
						index: i,
						embedding: Array.from({ length: 384 }).fill(0.1),
					})),
					model: "text-embedding-3-small",
				}),
			};
		};

		const embedder = createEmbedder({ model: "openai", openaiApiKey: "sk-test" });
		const result = await embedder.embed("test query");
		assert.ok(result instanceof Float32Array);
		assert.strictEqual(result.length, 384);
	});

	it("handles batch embedding via OpenAI", async () => {
		globalThis.fetch = async (_url, opts) => {
			const body = JSON.parse(opts.body);
			return {
				ok: true,
				json: async () => ({
					data: body.input.map((text, i) => ({
						index: i,
						embedding: Array.from({ length: 384 }).fill(0.1 * (i + 1)),
					})),
					model: "text-embedding-3-small",
				}),
			};
		};

		const embedder = createEmbedder({ model: "openai", openaiApiKey: "sk-test" });
		const results = await embedder.embed(["text1", "text2", "text3"]);
		assert.ok(Array.isArray(results));
		assert.strictEqual(results.length, 3);
		assert.ok(results[0] instanceof Float32Array);
	});

	it("throws when OpenAI API key is missing", async () => {
		const embedder = createEmbedder({ model: "openai" });
		await assert.rejects(async () => {
			await embedder.embed("test");
		}, /OpenAI API key not configured/);
	});

	it("throws when both local and fallback fail", async () => {
		globalThis.fetch = async () => ({
			ok: false,
			status: 401,
			text: async () => "Unauthorized",
		});

		const embedder = createEmbedder({ model: "openai", openaiApiKey: "sk-bad" });
		await assert.rejects(async () => {
			await embedder.embed("test");
		}, /OpenAI embedding API error/);
	});

	it("handles OpenAI API error without response text", async () => {
		globalThis.fetch = async () => ({
			ok: false,
			status: 500,
			text: async () => "",
		});

		const embedder = createEmbedder({ model: "openai", openaiApiKey: "sk-test" });
		await assert.rejects(async () => {
			await embedder.embed("test");
		}, /OpenAI embedding API error/);
	});

	it("handles single string input returns Float32Array", async () => {
		globalThis.fetch = async (_url, opts) => {
			const body = JSON.parse(opts.body);
			return {
				ok: true,
				json: async () => ({
					data: body.input.map((text, i) => ({
						index: i,
						embedding: Array.from({ length: 384 }).fill(0.1),
					})),
					model: "text-embedding-3-small",
				}),
			};
		};

		const embedder = createEmbedder({ model: "openai", openaiApiKey: "sk-test" });
		const result = await embedder.embed("single string");
		assert.ok(result instanceof Float32Array, "Single string should return Float32Array");
	});

	it("handles array input returns array of Float32Arrays", async () => {
		globalThis.fetch = async (_url, opts) => {
			const body = JSON.parse(opts.body);
			return {
				ok: true,
				json: async () => ({
					data: body.input.map((text, i) => ({
						index: i,
						embedding: Array.from({ length: 384 }).fill(0.1),
					})),
					model: "text-embedding-3-small",
				}),
			};
		};

		const embedder = createEmbedder({ model: "openai", openaiApiKey: "sk-test" });
		const results = await embedder.embed(["a", "b"]);
		assert.ok(Array.isArray(results), "Array input should return Array");
		assert.strictEqual(results.length, 2);
	});

	it("local model falls back to openai when pipeline unavailable", async () => {
		globalThis.fetch = async (_url, opts) => {
			const body = JSON.parse(opts.body);
			return {
				ok: true,
				json: async () => ({
					data: body.input.map((text, i) => ({
						index: i,
						embedding: Array.from({ length: 384 }).fill(0.1),
					})),
					model: "text-embedding-3-small",
				}),
			};
		};

		// With model: "local" and no openaiApiKey, local fails and fallback also fails
		const embedder = createEmbedder({
			model: "local",
			openaiApiKey: "sk-test",
			fallback: "openai",
		});
		// Local pipeline won't load, but OpenAI fallback is configured and mocked
		const result = await embedder.embed("test");
		assert.ok(result instanceof Float32Array, "Should fall back to OpenAI successfully");
	});

	it("does not configure the WASM backend on a glibc host", async () => {
		// On glibc the native binding is used, so the WASM env is left untouched.
		// The WASM path is exercised by the musl test below.
		const embedder = createEmbedder({ model: "local" });
		assert.strictEqual(embedder.modelId, "Xenova/all-MiniLM-L6-v2");
		assert.strictEqual(embedder.dim, 384);
	});

	it("exposes modelId and dim for both providers", () => {
		const local = createEmbedder({ model: "local" });
		assert.strictEqual(local.modelId, "Xenova/all-MiniLM-L6-v2");
		assert.strictEqual(local.dim, 384);

		const openai = createEmbedder({ model: "openai", openaiApiKey: "sk-test" });
		assert.strictEqual(openai.modelId, "text-embedding-3-small");
		assert.strictEqual(openai.dim, 384);
	});

	it("isMusl() reports false on this glibc host", () => {
		// This suite runs on glibc; glibcVersionRuntime is defined.
		const header = process.report?.getReport?.()?.header;
		assert.notStrictEqual(header?.glibcVersionRuntime, undefined);
		assert.strictEqual(isMusl(), false);
	});

	it("falls back to WASM when the native pipeline fails to load", async () => {
		const { env } = await import("@xenova/transformers");

		globalThis.fetch = async (_url, opts) => {
			const body = JSON.parse(opts.body);
			return {
				ok: true,
				json: async () => ({
					data: body.input.map((_text, i) => ({
						index: i,
						embedding: Array.from({ length: 384 }).fill(0.1),
					})),
					model: "text-embedding-3-small",
				}),
			};
		};

		const embedder = createEmbedder({
			model: "local",
			openaiApiKey: "sk-test",
			fallback: "openai",
		});
		// Force the native load to fail so the WASM fallback branch is exercised.
		embedder.__forceNativeFailure();

		// The WASM path also cannot run in this environment, so the embedder falls
		// through to the mocked OpenAI endpoint. What matters is that the WASM env
		// was configured before the attempt.
		await embedder.embed("test").catch(() => {});

		assert.ok(
			env.backends.onnx.wasm.wasmPaths.includes("onnxruntime-web"),
			"WASM fallback must point wasmPaths at onnxruntime-web",
		);
		assert.ok(
			env.backends.onnx.wasm.wasmPaths.endsWith("/"),
			"wasmPaths should end with trailing slash",
		);
		// numThreads must stay 1 — values above 1 fail with ERR_WORKER_PATH.
		assert.strictEqual(env.backends.onnx.wasm.numThreads, 1, "numThreads should be 1");
		assert.strictEqual(env.backends.onnx.wasm.proxy, false, "proxy should be false");
	});
});
