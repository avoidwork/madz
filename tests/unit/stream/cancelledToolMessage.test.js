import { describe, it } from "node:test";
import assert from "node:assert";
import { isCancelledTool } from "../../../src/shared/cancelledToolMessage.js";

// Wording emitted by deepagents 1.17.1's patchDanglingToolCalls.
const CANCELLED =
	"Tool call process with id call_28d6su2l did not complete - no result was recorded. It may have been cancelled or interrupted.";

describe("isCancelledTool", () => {
	it("returns false for a normal tool message", () => {
		assert.strictEqual(isCancelledTool({ status: "success", content: "ok" }), false);
	});
	it("returns true for the synthetic cancelled message", () => {
		assert.strictEqual(isCancelledTool({ status: "error", content: CANCELLED }), true);
	});
	it("returns false for a non-cancelled error", () => {
		assert.strictEqual(isCancelledTool({ status: "error", content: "boom" }), false);
	});
	it("requires error status when one is present", () => {
		assert.strictEqual(isCancelledTool({ status: "success", content: CANCELLED }), false);
	});
	it("handles content blocks and nullish input", () => {
		assert.strictEqual(
			isCancelledTool({ status: "error", content: [{ type: "text", text: CANCELLED }] }),
			true,
		);
		assert.strictEqual(isCancelledTool(null), false);
		assert.strictEqual(isCancelledTool({ status: "error", content: 5 }), false);
	});
	it("matches the structural form regardless of the trailing sentence", () => {
		// The dependency has reworded this message once already. The detector keys
		// on the stable form, so a different trailing sentence still matches.
		assert.strictEqual(
			isCancelledTool({
				status: "error",
				content: "Tool call web with id xyz did not complete for some other reason.",
			}),
			true,
		);
	});
	it("does not match a real tool failure with different text", () => {
		assert.strictEqual(
			isCancelledTool({ status: "error", content: "Command exited with code 1" }),
			false,
		);
	});
	it("reads text from a stream event", () => {
		assert.strictEqual(isCancelledTool({ data: { text: CANCELLED } }), true);
		assert.strictEqual(isCancelledTool({ text: CANCELLED, status: "error" }), true);
		assert.strictEqual(isCancelledTool({ text: CANCELLED, status: "success" }), false);
		assert.strictEqual(isCancelledTool({ text: "normal" }), false);
		assert.strictEqual(isCancelledTool(undefined), false);
	});
	it("detects a status-less stream event", () => {
		// Stream events carry no status. Merging the two predicates must not
		// tighten the gate into "always require error", or the live-stream path
		// stops suppressing and the message renders again.
		assert.strictEqual(isCancelledTool({ data: { text: CANCELLED } }), true);
		assert.strictEqual(isCancelledTool({ text: CANCELLED }), true);
	});
});
