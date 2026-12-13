/**
 * Tests for the shared spreadsheet utility.
 * @see {@link src/tools/spreadsheet/util.js}
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { safeNumber } from "../../../../src/tools/spreadsheet/util.js";

describe("safeNumber", () => {
	it("should pass through numbers", () => {
		assert.strictEqual(safeNumber(42), 42);
		assert.strictEqual(safeNumber(0), 0);
		assert.strictEqual(safeNumber(-3.14), -3.14);
	});

	it("should convert numeric strings", () => {
		assert.strictEqual(safeNumber("42"), 42);
		assert.strictEqual(safeNumber("3.14"), 3.14);
		assert.strictEqual(safeNumber("-7"), -7);
	});

	it("should return 0 for non-numeric strings", () => {
		assert.strictEqual(safeNumber("abc"), 0);
		assert.strictEqual(safeNumber("hello world"), 0);
	});

	it("should return 0 for empty string", () => {
		assert.strictEqual(safeNumber(""), 0);
	});

	it("should return 0 for whitespace-only string", () => {
		assert.strictEqual(safeNumber("   "), 0);
		assert.strictEqual(safeNumber("\t\n"), 0);
	});

	it("should return epoch millis for Date", () => {
		const date = new Date("2024-01-15T00:00:00.000Z");
		assert.strictEqual(safeNumber(date), date.getTime());
	});

	it("should return 0 for null", () => {
		assert.strictEqual(safeNumber(null), 0);
	});

	it("should return 0 for undefined", () => {
		assert.strictEqual(safeNumber(undefined), 0);
	});

	it("should return 0 for boolean", () => {
		assert.strictEqual(safeNumber(true), 0);
		assert.strictEqual(safeNumber(false), 0);
	});

	it("should return 0 for objects", () => {
		assert.strictEqual(safeNumber({}), 0);
		assert.strictEqual(safeNumber([]), 0);
	});

	it("should pass through Infinity", () => {
		assert.strictEqual(safeNumber(Infinity), Infinity);
		assert.strictEqual(safeNumber(-Infinity), -Infinity);
	});

	it("should pass through NaN (number passthrough)", () => {
		assert.ok(Number.isNaN(safeNumber(NaN)));
	});

	it("should return 0 for numeric string NaN", () => {
		assert.strictEqual(safeNumber("NaN"), 0);
	});
});
