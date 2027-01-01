/**
 * Backends config schema tests.
 * Covers BackendsSchema defaults, valid entries, and route validation.
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { BackendsSchema, BackendEntrySchema } from "../../../../src/config/schemas/backends.js";

describe("BackendsSchema", () => {
	it("should default to an empty record", () => {
		const result = BackendsSchema.parse(undefined);
		assert.deepStrictEqual(result, {});
	});

	it("should parse a valid backend entry", () => {
		const result = BackendsSchema.parse({
			mine: { module: "./backends/mine.js", route: "/mine/" },
		});
		assert.strictEqual(result.mine.module, "./backends/mine.js");
		assert.strictEqual(result.mine.route, "/mine/");
	});

	it("should default enabled to true", () => {
		const result = BackendEntrySchema.parse({
			module: "./backends/mine.js",
			route: "/mine/",
		});
		assert.strictEqual(result.enabled, true);
	});

	it("should preserve an explicit enabled: false", () => {
		const result = BackendEntrySchema.parse({
			module: "./backends/mine.js",
			route: "/mine/",
			enabled: false,
		});
		assert.strictEqual(result.enabled, false);
	});

	it("should reject a route that does not start with /", () => {
		assert.throws(
			() => BackendEntrySchema.parse({ module: "./b.js", route: "mine" }),
			(err) => err.issues.some((i) => i.message.includes("must start with '/'")),
		);
	});

	it("should reject the reserved root route /", () => {
		assert.throws(
			() => BackendEntrySchema.parse({ module: "./b.js", route: "/" }),
			(err) => err.issues.some((i) => i.message.includes("reserved")),
		);
	});

	it("should reject an entry missing module", () => {
		assert.throws(() => BackendEntrySchema.parse({ route: "/mine/" }));
	});

	it("should reject an entry missing route", () => {
		assert.throws(() => BackendEntrySchema.parse({ module: "./b.js" }));
	});

	it("should parse multiple named entries", () => {
		const result = BackendsSchema.parse({
			a: { module: "./a.js", route: "/a/" },
			b: { module: "./b.js", route: "/b", enabled: false },
		});
		assert.deepStrictEqual(Object.keys(result), ["a", "b"]);
		assert.strictEqual(result.b.enabled, false);
	});
});
