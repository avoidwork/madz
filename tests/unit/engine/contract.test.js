import { describe, it } from "node:test";
import assert from "node:assert";
import {
	CommandSchema,
	StreamEventSchema,
	validateCommand,
	validateStreamEvent,
} from "../../../src/engine/contract.js";

describe("engine contract — commands", () => {
	it("accepts a valid send command", () => {
		const cmd = validateCommand({ type: "send", message: "hello" });
		assert.strictEqual(cmd.type, "send");
		assert.strictEqual(cmd.message, "hello");
	});

	it("rejects a send command with an empty message", () => {
		assert.throws(() => validateCommand({ type: "send", message: "" }));
	});

	it("accepts a valid resume command", () => {
		const cmd = validateCommand({ type: "resume", answer: "yes", interruptId: "i1" });
		assert.strictEqual(cmd.type, "resume");
		assert.strictEqual(cmd.answer, "yes");
	});

	it("accepts a resume command without an interruptId", () => {
		const cmd = validateCommand({ type: "resume", answer: "yes" });
		assert.strictEqual(cmd.interruptId, undefined);
	});

	it("accepts an abort command", () => {
		const cmd = validateCommand({ type: "abort" });
		assert.strictEqual(cmd.type, "abort");
	});

	it("accepts a switchProvider command", () => {
		const cmd = validateCommand({ type: "switchProvider", provider: "azure" });
		assert.strictEqual(cmd.provider, "azure");
	});

	it("rejects a switchProvider command with an empty provider", () => {
		assert.throws(() => validateCommand({ type: "switchProvider", provider: "" }));
	});

	it("accepts listSessions and getContext commands", () => {
		assert.strictEqual(validateCommand({ type: "listSessions" }).type, "listSessions");
		assert.strictEqual(validateCommand({ type: "getContext" }).type, "getContext");
	});

	it("rejects an unknown command type", () => {
		assert.throws(() => validateCommand({ type: "destroyEverything" }));
	});

	it("rejects a command with no type", () => {
		assert.throws(() => validateCommand({ message: "hello" }));
	});
});

describe("engine contract — stream events", () => {
	it("accepts a message event", () => {
		const ev = validateStreamEvent({ type: "message", text: "hi" });
		assert.strictEqual(ev.type, "message");
	});

	it("accepts a reasoning event with an id", () => {
		const ev = validateStreamEvent({ type: "reasoning", text: "thinking", id: "b1" });
		assert.strictEqual(ev.id, "b1");
	});

	it("accepts a tool event", () => {
		const ev = validateStreamEvent({ type: "tool", text: "result", name: "file" });
		assert.strictEqual(ev.name, "file");
	});

	it("accepts a clarify event with allowedDecisions", () => {
		const ev = validateStreamEvent({
			type: "clarify",
			question: "Proceed?",
			allowedDecisions: ["yes", "no"],
			interruptId: "i1",
		});
		assert.deepStrictEqual(ev.allowedDecisions, ["yes", "no"]);
	});

	it("accepts tool start/end events", () => {
		assert.strictEqual(
			validateStreamEvent({ type: "on_tool_start", name: "file" }).type,
			"on_tool_start",
		);
		assert.strictEqual(
			validateStreamEvent({ type: "on_tool_end", name: "file" }).type,
			"on_tool_end",
		);
	});

	it("accepts subagent events", () => {
		const ev = validateStreamEvent({
			type: "subagent_message",
			text: "sub output",
			subagentType: "coding",
		});
		assert.strictEqual(ev.subagentType, "coding");
	});

	it("accepts an async subagent notification", () => {
		const ev = validateStreamEvent({
			type: "async_subagent_notification",
			text: "done",
		});
		assert.strictEqual(ev.type, "async_subagent_notification");
	});

	it("accepts a loop event", () => {
		const ev = validateStreamEvent({ type: "loop", kind: "repetition", detail: "x" });
		assert.strictEqual(ev.kind, "repetition");
	});

	it("rejects an unknown event type", () => {
		assert.throws(() => validateStreamEvent({ type: "mystery", text: "x" }));
	});

	it("rejects a message event with no text", () => {
		assert.throws(() => validateStreamEvent({ type: "message" }));
	});
});

describe("engine contract — schema exports", () => {
	it("CommandSchema is a discriminated union over the command types", () => {
		assert.ok(CommandSchema.safeParse({ type: "abort" }).success);
		assert.ok(!CommandSchema.safeParse({ type: "nope" }).success);
	});

	it("StreamEventSchema is a discriminated union over the event types", () => {
		assert.ok(StreamEventSchema.safeParse({ type: "message", text: "x" }).success);
		assert.ok(!StreamEventSchema.safeParse({ type: "nope" }).success);
	});
});
