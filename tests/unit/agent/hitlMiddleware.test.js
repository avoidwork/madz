/**
 * HITL middleware builder tests (issue #2872).
 * Covers buildHitlMiddleware: empty config → null, unknown tool names →
 * warn + skip (fail-soft), valid config → middleware instance with the
 * mapped interruptOn, and all-invalid config → null.
 */

import { describe, it, mock } from "node:test";
import assert from "node:assert";
import { buildHitlMiddleware } from "../../../src/agent/hitlMiddleware.js";
import { logger } from "../../../src/shared/logger.js";

describe("buildHitlMiddleware", () => {
	it("returns null when interruptOn is absent or empty", () => {
		assert.strictEqual(buildHitlMiddleware({}, ["file"]), null);
		assert.strictEqual(buildHitlMiddleware({ agent: {} }, ["file"]), null);
		assert.strictEqual(buildHitlMiddleware({ agent: { interruptOn: {} } }, ["file"]), null);
	});

	it("returns null when every entry names an unknown tool", () => {
		const warn = mock.method(logger, "warn", () => {});
		try {
			const result = buildHitlMiddleware({ agent: { interruptOn: { typo_tool: true } } }, [
				"file",
				"execute",
			]);
			assert.strictEqual(result, null);
			assert.ok(warn.mock.calls.length >= 1);
			const logged = warn.mock.calls.map((c) => c.arguments[0]);
			assert.ok(logged.some((meta) => meta?.tool === "typo_tool"));
		} finally {
			warn.mock.restore();
		}
	});

	it("skips unknown tools with a warning but keeps known ones", () => {
		const warn = mock.method(logger, "warn", () => {});
		try {
			const result = buildHitlMiddleware(
				{ agent: { interruptOn: { typo_tool: true, file: true } } },
				["file", "execute"],
			);
			assert.notStrictEqual(result, null);
			const logged = warn.mock.calls.map((c) => c.arguments[0]);
			assert.ok(logged.some((meta) => meta?.tool === "typo_tool"));
		} finally {
			warn.mock.restore();
		}
	});

	it("builds a middleware for boolean and object policies", () => {
		const result = buildHitlMiddleware(
			{
				agent: {
					interruptOn: {
						file: true,
						execute: false,
						shell: {
							allowedDecisions: ["approve", "reject"],
							description: "Review shell command",
							rejectionMessage: "not allowed",
						},
					},
				},
			},
			["file", "execute", "shell"],
		);
		assert.notStrictEqual(result, null);
		assert.strictEqual(typeof result, "object");
	});

	it("handles a missing toolNames list by skipping everything", () => {
		const warn = mock.method(logger, "warn", () => {});
		try {
			const result = buildHitlMiddleware({ agent: { interruptOn: { file: true } } }, []);
			assert.strictEqual(result, null);
			assert.ok(warn.mock.calls.length >= 1);
		} finally {
			warn.mock.restore();
		}
	});
});
