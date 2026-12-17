import { describe, it } from "node:test";
import assert from "node:assert";
import React from "react";
import { renderToString } from "ink";
import { MemoryPanel, shouldUseSplitLayout } from "../../../src/tui/memoryPanel.js";

describe("shouldUseSplitLayout", () => {
	it("uses the split layout on wide terminals", () => {
		assert.strictEqual(shouldUseSplitLayout(80), true);
		assert.strictEqual(shouldUseSplitLayout(120), true);
	});

	it("falls back to the stacked layout on narrow terminals", () => {
		assert.strictEqual(shouldUseSplitLayout(79), false);
		assert.strictEqual(shouldUseSplitLayout(40), false);
	});
});

describe("MemoryPanel", () => {
	it("renders the memories header", () => {
		const result = renderToString(
			React.createElement(MemoryPanel, {
				config: {},
				activeView: "memories",
			}),
		);
		assert.ok(result.includes("Memories"));
	});

	it("renders the loading state", () => {
		const result = renderToString(
			React.createElement(MemoryPanel, {
				config: {},
				activeView: "memories",
			}),
		);
		assert.ok(result.includes("Loading memories..."));
	});
});
