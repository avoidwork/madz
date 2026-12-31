/**
 * PII redaction middleware tests (issue #2847).
 * Covers the agent.pii config schema, the buildPiiMiddlewares builder
 * (construction, fail-safe unknown types, custom patterns), and the
 * strategy semantics of the underlying langchain piiMiddleware.
 */

import { describe, it, mock } from "node:test";
import assert from "node:assert";
import { PiiSchema, PiiDetectorSchema, AgentSchema } from "../../../src/config/schemas/agent.js";
import { buildPiiMiddlewares } from "../../../src/agent/deepAgents.js";
import { detectEmail, applyStrategy, PIIDetectionError } from "langchain";
import { logger } from "../../../src/shared/logger.js";

describe("PiiSchema", () => {
	it("defaults to disabled with email/redact and credit_card/mask detectors", () => {
		const result = PiiSchema.parse({});
		assert.strictEqual(result.enabled, false);
		assert.deepStrictEqual(result.detectors, [
			{ type: "email", strategy: "redact" },
			{ type: "credit_card", strategy: "mask" },
		]);
	});

	it("parses a custom detector with a pattern", () => {
		const result = PiiSchema.parse({
			enabled: true,
			detectors: [{ type: "employee_id", strategy: "hash", pattern: "EMP-[0-9]+" }],
		});
		assert.strictEqual(result.enabled, true);
		assert.deepStrictEqual(result.detectors, [
			{ type: "employee_id", strategy: "hash", pattern: "EMP-[0-9]+" },
		]);
	});

	it("rejects an invalid strategy", () => {
		assert.throws(() => PiiDetectorSchema.parse({ type: "email", strategy: "nope" }));
	});

	it("accepts all four strategies", () => {
		for (const strategy of ["redact", "mask", "hash", "block"]) {
			const result = PiiDetectorSchema.parse({ type: "email", strategy });
			assert.strictEqual(result.strategy, strategy);
		}
	});

	it("wires pii into AgentSchema with defaults", () => {
		const result = AgentSchema.parse({});
		assert.strictEqual(result.pii.enabled, false);
		assert.strictEqual(result.pii.detectors.length, 2);
	});
});

describe("buildPiiMiddlewares", () => {
	it("returns an empty array when the config is absent or disabled", () => {
		assert.deepStrictEqual(buildPiiMiddlewares(), []);
		assert.deepStrictEqual(buildPiiMiddlewares(null), []);
		assert.deepStrictEqual(buildPiiMiddlewares({ enabled: false }), []);
		assert.deepStrictEqual(
			buildPiiMiddlewares({ enabled: false, detectors: [{ type: "email", strategy: "redact" }] }),
			[],
		);
	});

	it("builds one middleware per built-in detector when enabled", () => {
		const middlewares = buildPiiMiddlewares({
			enabled: true,
			detectors: [
				{ type: "email", strategy: "redact" },
				{ type: "credit_card", strategy: "mask" },
			],
		});
		assert.strictEqual(middlewares.length, 2);
		for (const mw of middlewares) {
			assert.ok(mw, "middleware instance is defined");
		}
	});

	it("applies schema defaults when only enabled is set", () => {
		const middlewares = buildPiiMiddlewares(PiiSchema.parse({ enabled: true }));
		assert.strictEqual(middlewares.length, 2);
	});

	it("skips an unknown type without a pattern and warns, never throws", () => {
		const warn = mock.method(logger, "warn", () => {});
		try {
			const middlewares = buildPiiMiddlewares({
				enabled: true,
				detectors: [
					{ type: "employee_id", strategy: "redact" },
					{ type: "email", strategy: "redact" },
				],
			});
			assert.strictEqual(middlewares.length, 1);
			assert.strictEqual(warn.mock.callCount(), 1);
			assert.match(warn.mock.calls[0].arguments.at(-1), /employee_id/);
		} finally {
			warn.mock.restore();
		}
	});

	it("registers a custom pattern detector for an unknown type", () => {
		const middlewares = buildPiiMiddlewares({
			enabled: true,
			detectors: [{ type: "employee_id", strategy: "hash", pattern: "EMP-[0-9]+" }],
		});
		assert.strictEqual(middlewares.length, 1);
	});

	it("returns an empty array when every detector is skipped", () => {
		const warn = mock.method(logger, "warn", () => {});
		try {
			const middlewares = buildPiiMiddlewares({
				enabled: true,
				detectors: [{ type: "employee_id", strategy: "redact" }],
			});
			assert.deepStrictEqual(middlewares, []);
		} finally {
			warn.mock.restore();
		}
	});
});

describe("PII strategy semantics (langchain piiMiddleware primitives)", () => {
	it("redact replaces emails with [REDACTED_EMAIL]", () => {
		const content = "reach me at mads@example.com please";
		const matches = detectEmail(content);
		assert.strictEqual(matches.length, 1);
		const result = applyStrategy(content, matches, "redact", "email");
		assert.strictEqual(result, "reach me at [REDACTED_EMAIL] please");
	});

	it("mask partially masks content", () => {
		const content = "card 4111111111111111 end";
		const matches = detectEmail(content);
		assert.strictEqual(matches.length, 0);
		// Mask semantics on an email-shaped match keep the domain readable.
		const emailMatches = detectEmail("ping admin@corp.io now");
		const masked = applyStrategy("ping admin@corp.io now", emailMatches, "mask", "email");
		assert.notStrictEqual(masked, "ping admin@corp.io now");
		assert.match(masked, /a\*\*\*@corp\.io/);
	});

	it("hash is deterministic across messages", () => {
		const first = applyStrategy("a@x.com", detectEmail("a@x.com"), "hash", "email");
		const second = applyStrategy("b@x.com", detectEmail("b@x.com"), "hash", "email");
		const again = applyStrategy("a@x.com", detectEmail("a@x.com"), "hash", "email");
		assert.strictEqual(first, again);
		assert.notStrictEqual(first, second);
		assert.match(first, /<email_hash:[0-9a-f]{8}>/);
	});

	it("block raises PIIDetectionError with type and positions", () => {
		const content = "secret: someone@internal.net";
		const matches = detectEmail(content);
		assert.throws(
			() => applyStrategy(content, matches, "block", "email"),
			(err) => err instanceof PIIDetectionError && err.piiType === "email",
		);
	});

	it("clean content passes through unchanged", () => {
		const content = "no personal data here at all";
		const matches = detectEmail(content);
		assert.strictEqual(matches.length, 0);
		assert.strictEqual(applyStrategy(content, matches, "redact", "email"), content);
	});

	it("transforms every match in a message with multiple PII instances", () => {
		const content = "cc a@x.com and b@y.com and c@z.com";
		const matches = detectEmail(content);
		assert.strictEqual(matches.length, 3);
		const result = applyStrategy(content, matches, "redact", "email");
		assert.strictEqual(result, "cc [REDACTED_EMAIL] and [REDACTED_EMAIL] and [REDACTED_EMAIL]");
		assert.ok(!result.includes("@x.com"));
		assert.ok(!result.includes("@y.com"));
		assert.ok(!result.includes("@z.com"));
	});
});
