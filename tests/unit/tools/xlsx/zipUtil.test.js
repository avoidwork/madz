/**
 * Tests for the shared XLSX zip-content utilities.
 * @see {@link src/tools/xlsx/zipUtil.js}
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { findSheetXml } from "../../../../src/tools/xlsx/zipUtil.js";

describe("findSheetXml", () => {
	it("should return content when sheet is present", () => {
		const zip = new Map();
		zip.set("xl/worksheets/sheet1.xml", "<sheet>data</sheet>");
		assert.strictEqual(findSheetXml(zip, "1"), "<sheet>data</sheet>");
	});

	it("should return null when sheet is absent", () => {
		const zip = new Map();
		zip.set("xl/worksheets/sheet1.xml", "<sheet>data</sheet>");
		assert.strictEqual(findSheetXml(zip, "2"), null);
	});

	it("should return null for an empty map", () => {
		assert.strictEqual(findSheetXml(new Map(), "1"), null);
	});

	it("should handle a zip map with extra worksheet variants", () => {
		const zip = new Map();
		zip.set("xl/worksheets/sheet1.xml", "<sheet>one</sheet>");
		zip.set("xl/worksheets/sheet2.xml", "<sheet>two</sheet>");
		zip.set("xl/worksheets/sheet3.xml", "<sheet>three</sheet>");
		assert.strictEqual(findSheetXml(zip, "2"), "<sheet>two</sheet>");
	});

	it("should return null when the map has the key but with a different sheet id", () => {
		const zip = new Map();
		zip.set("xl/worksheets/sheet10.xml", "<sheet>ten</sheet>");
		assert.strictEqual(findSheetXml(zip, "1"), null);
	});
});
