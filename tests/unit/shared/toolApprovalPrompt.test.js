/**
 * Tool-approval prompt/decision parsing tests (issue #2872).
 * Covers formatToolApprovalPrompt, parseDecision (all four decision types,
 * error cases), and applyRejectionMessage (fallback + user precedence).
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import {
	formatToolApprovalPrompt,
	parseDecision,
	applyRejectionMessage,
} from "../../../src/shared/toolApprovalPrompt.js";

describe("formatToolApprovalPrompt", () => {
	it("renders the pending action and allowed decisions", () => {
		const text = formatToolApprovalPrompt(
			[{ name: "file", args: { path: "/tmp/x" }, description: "write file" }],
			[{ actionName: "file", allowedDecisions: ["approve", "reject"] }],
		);
		assert.match(text, /Tool approval required/);
		assert.match(text, /file\(/);
		assert.match(text, /write file/);
		assert.match(text, /approve \/ reject/);
	});

	it("handles missing review configs", () => {
		const text = formatToolApprovalPrompt([{ name: "execute", args: {} }], []);
		assert.match(text, /execute/);
	});
});

describe("parseDecision", () => {
	it("parses approve", () => {
		assert.deepStrictEqual(parseDecision("approve", "file"), {
			decision: { type: "approve" },
		});
	});

	it("parses reject with and without a message", () => {
		assert.deepStrictEqual(parseDecision("reject", "file"), {
			decision: { type: "reject" },
		});
		assert.deepStrictEqual(parseDecision("reject too risky", "file"), {
			decision: { type: "reject", message: "too risky" },
		});
	});

	it("parses respond with text", () => {
		assert.deepStrictEqual(parseDecision("respond here is the answer", "file"), {
			decision: { type: "respond", message: "here is the answer" },
		});
	});

	it("requires text for respond", () => {
		const result = parseDecision("respond", "file");
		assert.strictEqual(result.decision, undefined);
		assert.match(result.error, /requires text/);
	});

	it("parses edit with a JSON object of args", () => {
		assert.deepStrictEqual(parseDecision('edit {"path": "/safe"}', "file"), {
			decision: { type: "edit", editedAction: { name: "file", args: { path: "/safe" } } },
		});
	});

	it("rejects invalid edit payloads", () => {
		assert.match(parseDecision("edit", "file").error, /requires a JSON object/);
		assert.match(parseDecision("edit notjson", "file").error, /valid JSON/);
		assert.match(parseDecision("edit [1,2]", "file").error, /JSON object/);
	});

	it("rejects unknown decision keywords", () => {
		const result = parseDecision("maybe", "file");
		assert.strictEqual(result.decision, undefined);
		assert.match(result.error, /unknown decision/);
	});

	it("is case-insensitive on the keyword", () => {
		assert.deepStrictEqual(parseDecision("APPROVE", "file"), {
			decision: { type: "approve" },
		});
	});
});

describe("applyRejectionMessage", () => {
	it("fills the configured message when the user supplied none", () => {
		const decision = { type: "reject" };
		applyRejectionMessage(decision, "policy violation");
		assert.strictEqual(decision.message, "policy violation");
	});

	it("keeps a user-supplied message", () => {
		const decision = { type: "reject", message: "mine" };
		applyRejectionMessage(decision, "configured");
		assert.strictEqual(decision.message, "mine");
	});

	it("leaves non-reject decisions untouched", () => {
		const decision = { type: "approve" };
		applyRejectionMessage(decision, "configured");
		assert.strictEqual(decision.message, undefined);
	});

	it("is a no-op without a configured message", () => {
		const decision = { type: "reject" };
		applyRejectionMessage(decision, undefined);
		assert.strictEqual(decision.message, undefined);
	});
});
