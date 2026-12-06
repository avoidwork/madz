import React, { createRef } from "react";
import { describe, it, afterEach } from "node:test";
import assert from "node:assert";
import { render } from "ink";
import ConversationArea from "../../../src/tui/conversationArea.js";

let unmount;
afterEach(() => {
	if (unmount) unmount();
});

function renderConversationArea(ref, hidden, messageCountRef) {
	return React.createElement(ConversationArea, {
		ref,
		config: { tui: { name: "Assistant" } },
		registry: null,
		sessionState: null,
		dispatchProvider: null,
		scheduleManager: null,
		onSaveSession: () => {},
		gcManager: null,
		gcTrigger: null,
		compactContext: null,
		getContextMessages: () => [],
		model: null,
		systemPrompt: "",
		messageCountRef,
		hidden,
	});
}

// Wording emitted by deepagents 1.17.1's patchDanglingToolCalls.
const CANCELLED =
	"Tool call process with id call_28d6su2l did not complete - no result was recorded. It may have been cancelled or interrupted.";

describe("ConversationArea loadConversation", () => {
	it("skips cancelled exchanges on the resume path", async () => {
		const ref = createRef();
		const messageCountRef = { current: 0 };
		const { unmount: um } = render(renderConversationArea(ref, false, messageCountRef));
		unmount = um;

		ref.current.loadConversation([
			{ role: "user", content: "hello" },
			{ role: "assistant", content: "hi" },
			{ role: "tool", content: CANCELLED, cancelled: true },
			{ role: "tool", content: "real failure" },
		]);

		// The flagged exchange stays in provider history but is never rendered.
		assert.strictEqual(
			ref.current.getSelectionMessages().length,
			3,
			"cancelled exchange is skipped on the resume path",
		);
		assert.strictEqual(messageCountRef.current, 3, "message count ref reflects the skip");
	});

	it("renders every exchange when none is flagged", async () => {
		const ref = createRef();
		const messageCountRef = { current: 0 };
		const { unmount: um } = render(renderConversationArea(ref, false, messageCountRef));
		unmount = um;

		ref.current.loadConversation([
			{ role: "user", content: "hello" },
			{ role: "assistant", content: "hi" },
		]);

		assert.strictEqual(ref.current.getSelectionMessages().length, 2);
	});
});
