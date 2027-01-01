import { describe, it } from "node:test";
import assert from "node:assert";
import { AgentSchema, PiiSchema, PiiDetectorSchema } from "../../../src/config/schemas/agent.js";

describe("pii-redaction config schema", () => {
	it("defaults pii.enabled to false", () => {
		const result = AgentSchema.parse({});
		assert.strictEqual(result.pii.enabled, false);
	});

	it("defaults pii.detectors to an empty array", () => {
		const result = AgentSchema.parse({});
		assert.deepStrictEqual(result.pii.detectors, []);
	});

	it("parses valid detector entries", () => {
		const result = PiiSchema.parse({
			enabled: true,
			detectors: [
				{ type: "email", strategy: "redact" },
				{ type: "credit_card", strategy: "mask" },
				{ type: "custom_ssn", strategy: "hash", pattern: "\\d{3}-\\d{2}-\\d{4}" },
			],
		});
		assert.strictEqual(result.enabled, true);
		assert.strictEqual(result.detectors.length, 3);
		assert.strictEqual(result.detectors[0].type, "email");
		assert.strictEqual(result.detectors[2].pattern, "\\d{3}-\\d{2}-\\d{4}");
	});

	it("rejects an invalid strategy", () => {
		assert.throws(() => PiiDetectorSchema.parse({ type: "email", strategy: "invalid" }));
	});

	it("rejects an empty type", () => {
		assert.throws(() => PiiDetectorSchema.parse({ type: "", strategy: "redact" }));
	});

	it("accepts a detector without a pattern (built-in type)", () => {
		const result = PiiDetectorSchema.parse({ type: "ip", strategy: "block" });
		assert.strictEqual(result.pattern, undefined);
	});

	it("accepts all four strategies", () => {
		for (const strategy of ["redact", "mask", "hash", "block"]) {
			const result = PiiDetectorSchema.parse({ type: "email", strategy });
			assert.strictEqual(result.strategy, strategy);
		}
	});
});

describe("pii middleware registration logic", () => {
	// Test the logic that decides which detectors produce middleware.
	// We replicate the registration logic here to verify the decision tree
	// without needing a full orchestrator setup.
	const BUILT_IN_TYPES = new Set(["email", "credit_card", "ip", "mac_address", "url"]);

	function resolveDetectors(piiConfig) {
		const result = [];
		if (!piiConfig?.enabled || !Array.isArray(piiConfig.detectors)) return result;
		for (const det of piiConfig.detectors) {
			if (!BUILT_IN_TYPES.has(det.type) && !det.pattern) {
				continue; // skipped
			}
			result.push(det);
		}
		return result;
	}

	it("returns empty when disabled", () => {
		const result = resolveDetectors({
			enabled: false,
			detectors: [{ type: "email", strategy: "redact" }],
		});
		assert.strictEqual(result.length, 0);
	});

	it("returns empty when config is absent", () => {
		const result = resolveDetectors(undefined);
		assert.strictEqual(result.length, 0);
	});

	it("returns all valid built-in detectors", () => {
		const result = resolveDetectors({
			enabled: true,
			detectors: [
				{ type: "email", strategy: "redact" },
				{ type: "ip", strategy: "mask" },
			],
		});
		assert.strictEqual(result.length, 2);
	});

	it("skips unknown type without pattern", () => {
		const result = resolveDetectors({
			enabled: true,
			detectors: [{ type: "unknown_thing", strategy: "redact" }],
		});
		assert.strictEqual(result.length, 0);
	});

	it("accepts unknown type with pattern", () => {
		const result = resolveDetectors({
			enabled: true,
			detectors: [{ type: "custom_ssn", strategy: "hash", pattern: "\\d{3}" }],
		});
		assert.strictEqual(result.length, 1);
	});

	it("handles empty detectors array", () => {
		const result = resolveDetectors({ enabled: true, detectors: [] });
		assert.strictEqual(result.length, 0);
	});
});
