import { describe, it } from "node:test";
import assert from "node:assert";
import {
	RunCreateSchema,
	ThreadPatchSchema,
	ThreadStateUpdateSchema,
	StoreItemSchema,
	StoreSearchSchema,
	StreamEvents,
	buildMetadataEvent,
	buildValuesEvent,
	buildMessageEvent,
	buildEndEvent,
	buildErrorEvent,
	formatSSE,
} from "../../../src/agentProtocol/protocol.js";

describe("agentProtocol/protocol", () => {
	describe("RunCreateSchema", () => {
		it("accepts a valid run body", () => {
			const result = RunCreateSchema.safeParse({
				assistant_id: "agent",
				input: { messages: [{ role: "user", content: "hello" }] },
			});
			assert.strictEqual(result.success, true);
		});

		it("rejects a missing assistant_id", () => {
			const result = RunCreateSchema.safeParse({
				input: { messages: [{ role: "user", content: "hello" }] },
			});
			assert.strictEqual(result.success, false);
		});

		it("rejects empty messages", () => {
			const result = RunCreateSchema.safeParse({
				assistant_id: "agent",
				input: { messages: [] },
			});
			assert.strictEqual(result.success, false);
		});

		it("rejects an invalid role", () => {
			const result = RunCreateSchema.safeParse({
				assistant_id: "agent",
				input: { messages: [{ role: "robot", content: "hello" }] },
			});
			assert.strictEqual(result.success, false);
		});
	});

	describe("ThreadPatchSchema", () => {
		it("accepts metadata updates", () => {
			const result = ThreadPatchSchema.safeParse({ metadata: { tag: "x" } });
			assert.strictEqual(result.success, true);
		});

		it("rejects an invalid status", () => {
			const result = ThreadPatchSchema.safeParse({ status: "exploded" });
			assert.strictEqual(result.success, false);
		});
	});

	describe("ThreadStateUpdateSchema", () => {
		it("accepts values", () => {
			const result = ThreadStateUpdateSchema.safeParse({ values: { todos: [] } });
			assert.strictEqual(result.success, true);
		});

		it("rejects a missing values object", () => {
			const result = ThreadStateUpdateSchema.safeParse({});
			assert.strictEqual(result.success, false);
		});
	});

	describe("Store schemas", () => {
		it("accepts a valid store item", () => {
			const result = StoreItemSchema.safeParse({
				namespace: ["memories", "user"],
				key: "k1",
				value: { a: 1 },
			});
			assert.strictEqual(result.success, true);
		});

		it("rejects an empty namespace", () => {
			const result = StoreItemSchema.safeParse({ namespace: [], key: "k1", value: 1 });
			assert.strictEqual(result.success, false);
		});

		it("accepts a valid search with limit/offset", () => {
			const result = StoreSearchSchema.safeParse({
				namespace: ["memories"],
				limit: 10,
				offset: 0,
			});
			assert.strictEqual(result.success, true);
		});

		it("rejects a negative offset", () => {
			const result = StoreSearchSchema.safeParse({ namespace: ["memories"], offset: -1 });
			assert.strictEqual(result.success, false);
		});
	});

	describe("SSE event builders", () => {
		it("builds a metadata event", () => {
			const evt = buildMetadataEvent("run-1", "thread-1");
			assert.strictEqual(evt.event, StreamEvents.METADATA);
			assert.deepStrictEqual(evt.data, { run_id: "run-1", thread_id: "thread-1" });
		});

		it("builds a values event", () => {
			const evt = buildValuesEvent({ messages: [] });
			assert.strictEqual(evt.event, StreamEvents.VALUES);
			assert.deepStrictEqual(evt.data, { messages: [] });
		});

		it("builds a message event", () => {
			const evt = buildMessageEvent("hi");
			assert.strictEqual(evt.event, StreamEvents.MESSAGES);
			assert.strictEqual(evt.data.messages[0].content, "hi");
		});

		it("builds an end event", () => {
			const evt = buildEndEvent({ done: true });
			assert.strictEqual(evt.event, StreamEvents.END);
			assert.deepStrictEqual(evt.data, { done: true });
		});

		it("builds an error event without leaking stacks", () => {
			const evt = buildErrorEvent("boom");
			assert.strictEqual(evt.event, StreamEvents.ERROR);
			assert.strictEqual(evt.data.detail, "boom");
			assert.strictEqual(evt.data.stack, undefined);
		});

		it("formats events as SSE frames", () => {
			const frame = formatSSE(buildMetadataEvent("r", "t"));
			assert.ok(frame.startsWith("event: metadata\n"));
			assert.ok(frame.endsWith("\n\n"));
			const parsed = JSON.parse(frame.split("\n")[1].slice("data: ".length));
			assert.deepStrictEqual(parsed, { run_id: "r", thread_id: "t" });
		});
	});
});
