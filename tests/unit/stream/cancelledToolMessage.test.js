import { describe, it } from "node:test";
import assert from "node:assert";
import {
	isCancelledToolMessage,
	isCancelledToolEvent,
} from "../../../src/shared/cancelledToolMessage.js";

// Exact wording emitted by deepagents 1.17.1's patchDanglingToolCalls. Pinned
// here so a dependency rewording fails this suite loudly instead of silently
// reopening the leak (the detector matches structurally, so only this fixture
// needs to move when the wording changes).
const CANCELLED =
	"Tool call process with id call_28d6su2l did not complete - no result was recorded. It may have been cancelled or interrupted.";

describe("isCancelledToolMessage", () => {
	it("returns false for a normal tool message", () => {
		assert.strictEqual(isCancelledToolMessage({ status: "success", content: "ok" }), false);
	});
	it("returns true for the synthetic cancelled message", () => {
		assert.strictEqual(isCancelledToolMessage({ status: "error", content: CANCELLED }), true);
	});
	it("returns false for a non-cancelled error", () => {
		assert.strictEqual(isCancelledToolMessage({ status: "error", content: "boom" }), false);
	});
	it("requires error status", () => {
		assert.strictEqual(isCancelledToolMessage({ status: "success", content: CANCELLED }), false);
	});
	it("handles content blocks and nullish input", () => {
		assert.strictEqual(
			isCancelledToolMessage({ status: "error", content: [{ type: "text", text: CANCELLED }] }),
			true,
		);
		assert.strictEqual(isCancelledToolMessage(null), false);
		assert.strictEqual(isCancelledToolMessage({ status: "error", content: 5 }), false);
	});
	it("matches the structural form regardless of the trailing sentence", () => {
		// The dependency has reworded this message once already. The detector keys
		// on the stable form, so a different trailing sentence still matches.
		assert.strictEqual(
			isCancelledToolMessage({
				status: "error",
				content: "Tool call web with id xyz did not complete for some other reason.",
			}),
			true,
		);
	});
	it("does not match a real tool failure with different text", () => {
		assert.strictEqual(
			isCancelledToolMessage({ status: "error", content: "Command exited with code 1" }),
			false,
		);
	});
});

describe("isCancelledToolEvent", () => {
	it("matches text-only events and respects status when present", () => {
		assert.strictEqual(isCancelledToolEvent({ data: { text: CANCELLED } }), true);
		assert.strictEqual(isCancelledToolEvent({ text: CANCELLED, status: "error" }), true);
		assert.strictEqual(isCancelledToolEvent({ text: CANCELLED, status: "success" }), false);
		assert.strictEqual(isCancelledToolEvent({ text: "normal" }), false);
		assert.strictEqual(isCancelledToolEvent(undefined), false);
	});
});
