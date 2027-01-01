import { describe, it } from "node:test";
import assert from "node:assert";
import {
	createModelFallbackMiddleware,
	shouldFallback,
	parseModelSpec,
} from "../../../src/provider/modelFallbackMiddleware.js";

/** Minimal wrapModelCall request shape. */
function makeRequest() {
	return { messages: [{ role: "user", content: "hello" }], options: {} };
}

/** Create a mock model that returns a fixed result or throws. */
function mockModel(behavior) {
	return {
		invoke: async () => {
			if (typeof behavior === "function") return behavior();
			return behavior;
		},
	};
}

/** Build a minimal config with providers. */
function makeConfig(providers = {}) {
	return { providers };
}

/** Stub createModel factory that returns a mock model. */
function stubCreateModel(model) {
	return () => model;
}

describe("shouldFallback", () => {
	it("returns true for 500", () => {
		assert.strictEqual(shouldFallback({ status: 500 }), true);
	});

	it("returns true for 502", () => {
		assert.strictEqual(shouldFallback({ status: 502 }), true);
	});

	it("returns true for 503", () => {
		assert.strictEqual(shouldFallback({ status: 503 }), true);
	});

	it("returns true for 504", () => {
		assert.strictEqual(shouldFallback({ status: 504 }), true);
	});

	it("returns true for 429", () => {
		assert.strictEqual(shouldFallback({ status: 429 }), true);
	});

	it("returns true for 408", () => {
		assert.strictEqual(shouldFallback({ status: 408 }), true);
	});

	it("returns false for 400 (client error)", () => {
		assert.strictEqual(shouldFallback({ status: 400 }), false);
	});

	it("returns false for 401 (auth error)", () => {
		assert.strictEqual(shouldFallback({ status: 401 }), false);
	});

	it("returns false for 403 (forbidden)", () => {
		assert.strictEqual(shouldFallback({ status: 403 }), false);
	});

	it("returns false for 404 (not found)", () => {
		assert.strictEqual(shouldFallback({ status: 404 }), false);
	});

	it("returns true for network errors (ECONNREFUSED)", () => {
		assert.strictEqual(shouldFallback({ code: "ECONNREFUSED" }), true);
	});

	it("returns true for timeout errors (ETIMEDOUT)", () => {
		assert.strictEqual(shouldFallback({ code: "ETIMEDOUT" }), true);
	});

	it("returns false for AbortError", () => {
		assert.strictEqual(shouldFallback({ name: "AbortError" }), false);
	});

	it("returns false for ABORT_ERR code", () => {
		assert.strictEqual(shouldFallback({ code: "ABORT_ERR" }), false);
	});

	it("reads status from nested response object", () => {
		assert.strictEqual(shouldFallback({ response: { status: 503 } }), true);
	});

	it("returns true for generic errors with no status", () => {
		assert.strictEqual(shouldFallback(new Error("unknown")), true);
	});
});

describe("parseModelSpec", () => {
	it("parses provider:model correctly", () => {
		const result = parseModelSpec("azure:gpt-4o");
		assert.strictEqual(result.provider, "azure");
		assert.strictEqual(result.model, "gpt-4o");
	});

	it("handles model names with colons", () => {
		const result = parseModelSpec("openai:gpt-4o:latest");
		assert.strictEqual(result.provider, "openai");
		assert.strictEqual(result.model, "gpt-4o:latest");
	});

	it("throws on missing colon", () => {
		assert.throws(() => parseModelSpec("no-colon-here"), /expected "provider:model" format/);
	});
});

describe("createModelFallbackMiddleware", () => {
	it("names the middleware ModelFallback and exposes wrapModelCall", () => {
		const mw = createModelFallbackMiddleware({
			fallbackModels: ["backup:gpt-4o"],
			config: makeConfig({ backup: { model: "gpt-4o" } }),
			createModel: stubCreateModel(mockModel("ok")),
		});
		assert.strictEqual(mw.name, "ModelFallback");
		assert.strictEqual(typeof mw.wrapModelCall, "function");
	});

	it("throws on empty fallbackModels array", () => {
		assert.throws(
			() =>
				createModelFallbackMiddleware({
					fallbackModels: [],
					config: makeConfig(),
					createModel: stubCreateModel(mockModel("ok")),
				}),
			/non-empty array/,
		);
	});

	it("throws on unknown provider in fallback chain", () => {
		assert.throws(
			() =>
				createModelFallbackMiddleware({
					fallbackModels: ["unknown:model"],
					config: makeConfig({ openai: {} }),
					createModel: stubCreateModel(mockModel("ok")),
				}),
			/unknown provider "unknown"/,
		);
	});

	it("returns the primary result on success without fallback", async () => {
		const mw = createModelFallbackMiddleware({
			fallbackModels: ["backup:gpt-4o"],
			config: makeConfig({ backup: { model: "gpt-4o" } }),
			createModel: stubCreateModel(mockModel("fallback-result")),
		});
		const result = await mw.wrapModelCall(makeRequest(), async () => "primary-result");
		assert.strictEqual(result, "primary-result");
	});

	it("falls back to the next model on 503 error", async () => {
		const fallbackModel = mockModel("fallback-result");
		const mw = createModelFallbackMiddleware({
			fallbackModels: ["backup:gpt-4o"],
			config: makeConfig({ backup: { model: "gpt-4o" } }),
			createModel: stubCreateModel(fallbackModel),
		});
		const result = await mw.wrapModelCall(makeRequest(), async () => {
			const err = new Error("Service Unavailable");
			err.status = 503;
			throw err;
		});
		assert.strictEqual(result, "fallback-result");
	});

	it("falls back on 429 rate limit error", async () => {
		const fallbackModel = mockModel("rate-limit-fallback");
		const mw = createModelFallbackMiddleware({
			fallbackModels: ["backup:gpt-4o"],
			config: makeConfig({ backup: { model: "gpt-4o" } }),
			createModel: stubCreateModel(fallbackModel),
		});
		const result = await mw.wrapModelCall(makeRequest(), async () => {
			const err = new Error("Rate limited");
			err.status = 429;
			throw err;
		});
		assert.strictEqual(result, "rate-limit-fallback");
	});

	it("attaches _fallbackUsed to object results", async () => {
		const fallbackModel = mockModel({ content: "hello", role: "assistant" });
		const mw = createModelFallbackMiddleware({
			fallbackModels: ["backup:gpt-4o"],
			config: makeConfig({ backup: { model: "gpt-4o" } }),
			createModel: stubCreateModel(fallbackModel),
		});
		const result = await mw.wrapModelCall(makeRequest(), async () => {
			const err = new Error("down");
			err.status = 503;
			throw err;
		});
		assert.strictEqual(result.content, "hello");
		assert.strictEqual(result._fallbackUsed, "backup:gpt-4o");
	});

	it("does NOT fallback on 400 client error", async () => {
		let fallbackCalled = false;
		const mw = createModelFallbackMiddleware({
			fallbackModels: ["backup:gpt-4o"],
			config: makeConfig({ backup: { model: "gpt-4o" } }),
			createModel: stubCreateModel(
				mockModel(() => {
					fallbackCalled = true;
					return "should not reach";
				}),
			),
		});
		await assert.rejects(
			mw.wrapModelCall(makeRequest(), async () => {
				const err = new Error("Bad Request");
				err.status = 400;
				throw err;
			}),
			/Bad Request/,
		);
		assert.strictEqual(fallbackCalled, false);
	});

	it("does NOT fallback on AbortError", async () => {
		const mw = createModelFallbackMiddleware({
			fallbackModels: ["backup:gpt-4o"],
			config: makeConfig({ backup: { model: "gpt-4o" } }),
			createModel: stubCreateModel(mockModel("nope")),
		});
		const abortErr = new Error("Aborted");
		abortErr.name = "AbortError";
		await assert.rejects(
			mw.wrapModelCall(makeRequest(), async () => {
				throw abortErr;
			}),
			/Aborted/,
		);
	});

	it("walks the chain when first fallback also fails", async () => {
		const callOrder = [];
		const mw = createModelFallbackMiddleware({
			fallbackModels: ["backup1:gpt-4o", "backup2:gpt-4o"],
			config: makeConfig({
				backup1: { model: "gpt-4o" },
				backup2: { model: "gpt-4o" },
			}),
			createModel: (cfg) =>
				mockModel(() => {
					callOrder.push(cfg.model);
					if (callOrder.length === 1) {
						const err = new Error("also down");
						err.status = 503;
						throw err;
					}
					return "second-fallback-ok";
				}),
		});
		const result = await mw.wrapModelCall(makeRequest(), async () => {
			const err = new Error("primary down");
			err.status = 500;
			throw err;
		});
		assert.strictEqual(result, "second-fallback-ok");
		assert.strictEqual(callOrder.length, 2);
	});

	it("throws last error when all fallbacks exhausted", async () => {
		const mw = createModelFallbackMiddleware({
			fallbackModels: ["backup:gpt-4o"],
			config: makeConfig({ backup: { model: "gpt-4o" } }),
			createModel: stubCreateModel(
				mockModel(() => {
					const err = new Error("fallback also down");
					err.status = 503;
					throw err;
				}),
			),
		});
		await assert.rejects(
			mw.wrapModelCall(makeRequest(), async () => {
				const err = new Error("primary down");
				err.status = 500;
				throw err;
			}),
			/fallback also down/,
		);
	});

	it("stops chain on non-fallback error from a fallback model", async () => {
		let secondCalled = false;
		const mw = createModelFallbackMiddleware({
			fallbackModels: ["backup1:gpt-4o", "backup2:gpt-4o"],
			config: makeConfig({
				backup1: { model: "gpt-4o" },
				backup2: { model: "gpt-4o" },
			}),
			createModel: (cfg) => {
				if (cfg.model === "gpt-4o") {
					// First fallback: throw a 400 (non-fallback error)
					return mockModel(() => {
						const err = new Error("bad config");
						err.status = 400;
						throw err;
					});
				}
				return mockModel(() => {
					secondCalled = true;
					return "should not reach";
				});
			},
		});
		await assert.rejects(
			mw.wrapModelCall(makeRequest(), async () => {
				const err = new Error("primary down");
				err.status = 500;
				throw err;
			}),
			/bad config/,
		);
		assert.strictEqual(secondCalled, false);
	});

	it("invokes onFallback callback when fallback activates", async () => {
		const events = [];
		const mw = createModelFallbackMiddleware({
			fallbackModels: ["backup:gpt-4o"],
			config: makeConfig({ backup: { model: "gpt-4o" } }),
			createModel: stubCreateModel(mockModel("ok")),
			onFallback: (info) => events.push(info),
		});
		await mw.wrapModelCall(makeRequest(), async () => {
			const err = new Error("down");
			err.status = 503;
			throw err;
		});
		assert.strictEqual(events.length, 1);
		assert.strictEqual(events[0].from, "primary");
		assert.strictEqual(events[0].to, "backup:gpt-4o");
		assert.strictEqual(events[0].provider, "backup");
		assert.strictEqual(events[0].model, "gpt-4o");
		assert.strictEqual(events[0].attempt, 1);
	});

	it("respects abort signal during fallback chain", async () => {
		const controller = new AbortController();
		const mw = createModelFallbackMiddleware({
			fallbackModels: ["backup:gpt-4o"],
			config: makeConfig({ backup: { model: "gpt-4o" } }),
			createModel: stubCreateModel(mockModel("should not reach")),
		});
		const request = { ...makeRequest(), signal: controller.signal };
		// Abort before the fallback chain starts
		controller.abort();
		await assert.rejects(
			mw.wrapModelCall(request, async () => {
				const err = new Error("down");
				err.status = 503;
				throw err;
			}),
			/down/,
		);
	});

	it("passes provider config with model override to createModel", async () => {
		const createdConfigs = [];
		const mw = createModelFallbackMiddleware({
			fallbackModels: ["azure:gpt-4o-mini"],
			config: makeConfig({
				azure: { type: "azure-openai", model: "gpt-4o", temperature: 0.7 },
			}),
			createModel: (cfg) => {
				createdConfigs.push(cfg);
				return mockModel("ok");
			},
		});
		await mw.wrapModelCall(makeRequest(), async () => {
			const err = new Error("down");
			err.status = 500;
			throw err;
		});
		assert.strictEqual(createdConfigs.length, 1);
		assert.strictEqual(createdConfigs[0].type, "azure-openai");
		assert.strictEqual(createdConfigs[0].model, "gpt-4o-mini");
		assert.strictEqual(createdConfigs[0].temperature, 0.7);
	});

	it("caches model instances across calls", async () => {
		let createCount = 0;
		const mw = createModelFallbackMiddleware({
			fallbackModels: ["backup:gpt-4o"],
			config: makeConfig({ backup: { model: "gpt-4o" } }),
			createModel: () => {
				createCount++;
				return mockModel("ok");
			},
		});
		// First call triggers fallback
		await mw.wrapModelCall(makeRequest(), async () => {
			const err = new Error("down");
			err.status = 500;
			throw err;
		});
		// Second call also triggers fallback
		await mw.wrapModelCall(makeRequest(), async () => {
			const err = new Error("down");
			err.status = 500;
			throw err;
		});
		// Model should only be created once (cached)
		assert.strictEqual(createCount, 1);
	});
});
