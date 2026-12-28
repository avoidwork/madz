/**
 * Tests for the loop-nudge composition (issue 2814).
 * @see {@link src/tui/conversationArea.js}
 */

import { describe, it } from "node:test";
import assert from "node:assert";

describe("composeLoopNudge", () => {
	it("names the tool for a tool loop", async () => {
		const { composeLoopNudge } = await import("../../../src/tui/conversationArea.js");
		const nudge = composeLoopNudge({ kind: "tool", detail: "read" });
		assert.strictEqual(
			nudge,
			"You keep calling read with the same arguments. Try a different approach.",
		);
	});

	it("indicates repetition for a text chain loop", async () => {
		const { composeLoopNudge } = await import("../../../src/tui/conversationArea.js");
		const nudge = composeLoopNudge({ kind: "chain", detail: "let me reconsider the plan" });
		assert.strictEqual(
			nudge,
			'You\'re repeating the same text: "let me reconsider the plan". Try a different approach.',
		);
	});

	it("indicates repetition for a text run loop", async () => {
		const { composeLoopNudge } = await import("../../../src/tui/conversationArea.js");
		const nudge = composeLoopNudge({ kind: "run", detail: "ottawa" });
		assert.strictEqual(
			nudge,
			'You\'re repeating the same text: "ottawa". Try a different approach.',
		);
	});

	it("falls back to the generic message when context is missing", async () => {
		const { composeLoopNudge, GENERIC_LOOP_NUDGE } =
			await import("../../../src/tui/conversationArea.js");
		assert.strictEqual(composeLoopNudge(null), GENERIC_LOOP_NUDGE);
		assert.strictEqual(composeLoopNudge(undefined), GENERIC_LOOP_NUDGE);
		assert.strictEqual(composeLoopNudge({}), GENERIC_LOOP_NUDGE);
		assert.strictEqual(composeLoopNudge({ kind: "tool", detail: "" }), GENERIC_LOOP_NUDGE);
		assert.strictEqual(composeLoopNudge({ kind: "chain", detail: "" }), GENERIC_LOOP_NUDGE);
		assert.strictEqual(composeLoopNudge({ kind: "unknown", detail: "x" }), GENERIC_LOOP_NUDGE);
	});

	it("truncates a long quote to the limit", async () => {
		const { composeLoopNudge, LOOP_NUDGE_QUOTE_LIMIT } =
			await import("../../../src/tui/conversationArea.js");
		const long = "word ".repeat(500).trim();
		const nudge = composeLoopNudge({ kind: "chain", detail: long });
		// The quote inside the nudge is bounded by LOOP_NUDGE_QUOTE_LIMIT.
		const quoted = nudge.match(/"([^"]*)"/)[1];
		assert.ok(quoted.length <= LOOP_NUDGE_QUOTE_LIMIT);
	});

	it("strips control characters from the quote", async () => {
		const { composeLoopNudge } = await import("../../../src/tui/conversationArea.js");
		const nudge = composeLoopNudge({ kind: "chain", detail: "bad\u0000text\u001fhere" });
		assert.ok(!nudge.includes("\u0000"));
		assert.ok(!nudge.includes("\u001f"));
		assert.ok(nudge.includes("bad text here"));
	});
});
