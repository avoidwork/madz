/**
 * Model fallback integration tests (#2864).
 *
 * Drives a REAL createAgent with the REAL fallback middleware against a
 * mocked primary provider failure: transparent switch to the next model on
 * a 500, all-fallbacks-exhausted propagation, and a fallback model that also
 * fails. No real API calls — the model factory is injected.
 */

import { describe, it, beforeEach } from "node:test";
import assert from "node:assert";
import { createAgent } from "langchain";
import { AIMessage } from "@langchain/core/messages";
import { createModelFallbackMiddleware } from "../../src/provider/modelFallbackMiddleware.js";

/** Build a minimal config with a primary and a backup provider. */
function makeConfig() {
	return {
		providers: {
			primary: { type: "openai", model: "gpt-4o", credentials: { apiKey: "sk-test" } },
			backup: { type: "openai", model: "gpt-4o-mini", credentials: { apiKey: "sk-test" } },
		},
	};
}

/** Build an error carrying an HTTP status. */
function httpError(status, message) {
	const err = new Error(message);
	err.status = status;
	return err;
}

describe("integration - model fallback on provider failure", () => {
	let constructed;
	let config;

	beforeEach(() => {
		constructed = [];
		config = makeConfig();
	});

	/**
	 * Build a createModel stub that records the provider it was asked for
	 * and returns a model with the scripted behavior.
	 * @param {Function} behavior - Async function returning a result or throwing
	 * @returns {Function} The injected createModel factory
	 */
	function stubFactory(behavior) {
		return (providerConfig) => {
			constructed.push(providerConfig.model);
			return {
				invoke: async () => behavior(),
			};
		};
	}

	it("switches transparently to the fallback model on a primary 500", async () => {
		const middleware = createModelFallbackMiddleware({
			fallbackModels: ["backup:gpt-4o-mini"],
			config,
			createModel: stubFactory(async () => new AIMessage({ content: "served by backup" })),
		});

		const agent = createAgent({
			model: {
				invoke: async () => {
					throw httpError(500, "provider outage");
				},
			},
			tools: [],
			middleware: [middleware],
		});

		const result = await agent.invoke({
			messages: [{ role: "user", content: "hello" }],
		});

		const last = result.messages[result.messages.length - 1];
		assert.strictEqual(last.content, "served by backup");
		assert.deepStrictEqual(
			constructed,
			["gpt-4o-mini"],
			"the fallback model should be constructed with the backup provider's model name",
		);
	});

	it("propagates the last error when all fallbacks are exhausted", async () => {
		const middleware = createModelFallbackMiddleware({
			fallbackModels: ["backup:gpt-4o-mini"],
			config,
			createModel: stubFactory(async () => {
				throw httpError(503, "backup also down");
			}),
		});

		const agent = createAgent({
			model: {
				invoke: async () => {
					throw httpError(500, "primary down");
				},
			},
			tools: [],
			middleware: [middleware],
		});

		// LangGraph wraps thrown errors in a MiddlewareError; unwrap to the cause.
		const err = await agent.invoke({ messages: [{ role: "user", content: "hello" }] }).then(
			() => null,
			(e) => e?.cause ?? e,
		);
		assert.ok(err, "expected the invoke to reject");
		// The last error in the chain is the fallback's own failure.
		assert.strictEqual(err.status, 503);
		assert.match(err.message, /backup also down/);
	});

	it("propagates immediately when a fallback fails with a client error", async () => {
		const middleware = createModelFallbackMiddleware({
			fallbackModels: ["backup:gpt-4o-mini"],
			config,
			createModel: stubFactory(async () => {
				throw httpError(400, "bad request on fallback");
			}),
		});

		const agent = createAgent({
			model: {
				invoke: async () => {
					throw httpError(500, "primary down");
				},
			},
			tools: [],
			middleware: [middleware],
		});

		const err = await agent.invoke({ messages: [{ role: "user", content: "hello" }] }).then(
			() => null,
			(e) => e?.cause ?? e,
		);
		assert.ok(err, "expected the invoke to reject");
		assert.strictEqual(err.status, 400);
	});
});
