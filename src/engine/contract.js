import { z } from "zod";

/**
 * The frontend interface contract: the Zod-validated commands a frontend may
 * send to the engine, and the canonical stream event schema the engine emits.
 *
 * Scope (issue #2993): this contract governs the REMOTE transport boundary —
 * frontends connecting over the network transport (src/engine/transport.js),
 * such as a web UI or desktop app, consume these schemas with fail-closed
 * validation. In-process frontends (the Ink TUI, CLI modes) instead consume
 * the engine capability object returned by createEngine() in ./index.js,
 * which is the stable in-process API; they are not required to serialize
 * their calls through these schemas.
 *
 * Commands validate fail-closed: anything that does not match a schema is
 * rejected before reaching the engine.
 */

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

/** Send a user message to the engine on the current thread. */
export const SendMessageCommandSchema = z.object({
	type: z.literal("send"),
	message: z.string().min(1),
});

/** Resume a paused interrupt (e.g. clarify) with the user's answer. */
export const ResumeCommandSchema = z.object({
	type: z.literal("resume"),
	answer: z.string(),
	interruptId: z.string().optional(),
	expectedDecisions: z.boolean().optional(),
});

/** Abort the in-flight turn on the current thread. */
export const AbortCommandSchema = z.object({
	type: z.literal("abort"),
});

/** Switch the active LLM provider, rebuilding the orchestrator. */
export const SwitchProviderCommandSchema = z.object({
	type: z.literal("switchProvider"),
	provider: z.string().min(1),
});

/** List persisted sessions. */
export const ListSessionsCommandSchema = z.object({
	type: z.literal("listSessions"),
});

/** Get context usage (effective message window) for the current thread. */
export const GetContextCommandSchema = z.object({
	type: z.literal("getContext"),
});

/** Any command a frontend may send to the engine. */
export const CommandSchema = z.discriminatedUnion("type", [
	SendMessageCommandSchema,
	ResumeCommandSchema,
	AbortCommandSchema,
	SwitchProviderCommandSchema,
	ListSessionsCommandSchema,
	GetContextCommandSchema,
]);

// ---------------------------------------------------------------------------
// Stream events
// ---------------------------------------------------------------------------

/** Fields shared by every event the engine emits. */
const EventBase = z.object({
	type: z.string(),
	namespace: z.array(z.union([z.string(), z.array(z.string())])).optional(),
	subagentType: z.string().optional(),
	description: z.string().optional(),
});

/** A streamed assistant message delta. */
export const MessageEventSchema = EventBase.extend({
	type: z.literal("message"),
	text: z.string(),
	index: z.number().optional(),
});

/** A streamed reasoning delta. */
export const ReasoningEventSchema = EventBase.extend({
	type: z.literal("reasoning"),
	text: z.string(),
	id: z.string().optional(),
});

/** A tool result (ToolMessage text). */
export const ToolEventSchema = EventBase.extend({
	type: z.literal("tool"),
	text: z.string(),
	name: z.string().optional(),
});

/** A human-in-the-loop interrupt (e.g. clarify) pausing the agent. */
export const ClarifyEventSchema = EventBase.extend({
	type: z.literal("clarify"),
	question: z.string(),
	choices: z.array(z.string()).optional(),
	allowedDecisions: z.array(z.string()).optional(),
	interruptId: z.string().optional(),
});

/** A tool invocation start. */
export const ToolStartEventSchema = EventBase.extend({
	type: z.literal("on_tool_start"),
	name: z.string(),
	data: z.object({ input: z.unknown() }).optional(),
});

/** A tool invocation end. */
export const ToolEndEventSchema = EventBase.extend({
	type: z.literal("on_tool_end"),
	name: z.string(),
	data: z.object({ output: z.unknown() }).optional(),
});

/** A subagent-scoped event (message, reasoning, tool, tool start/end, done, error). */
export const SubagentEventSchema = EventBase.extend({
	type: z.enum([
		"subagent_message",
		"subagent_reasoning",
		"subagent_tool",
		"subagent_tool_start",
		"subagent_tool_end",
		"subagent_done",
		"subagent_error",
	]),
	text: z.string().optional(),
	name: z.string().optional(),
	id: z.string().optional(),
	data: z.unknown().optional(),
});

/** An async subagent completion notification. */
export const AsyncSubagentNotificationEventSchema = EventBase.extend({
	type: z.literal("async_subagent_notification"),
	text: z.string(),
	data: z.unknown().optional(),
});

/** A loop-detection verdict for the turn. */
export const LoopEventSchema = EventBase.extend({
	type: z.literal("loop"),
	kind: z.string(),
	detail: z.string().optional(),
});

/** Any event the engine emits on the canonical schema. */
export const StreamEventSchema = z.discriminatedUnion("type", [
	MessageEventSchema,
	ReasoningEventSchema,
	ToolEventSchema,
	ClarifyEventSchema,
	ToolStartEventSchema,
	ToolEndEventSchema,
	SubagentEventSchema,
	AsyncSubagentNotificationEventSchema,
	LoopEventSchema,
]);

/**
 * Validate an inbound command against the contract, failing closed.
 * @param {unknown} command - The raw command from a frontend
 * @returns {z.infer<typeof CommandSchema>} The validated command
 * @throws {z.ZodError} When the command does not match the contract
 */
export function validateCommand(command) {
	return CommandSchema.parse(command);
}

/**
 * Validate an outbound stream event against the canonical schema.
 * @param {unknown} event - The raw event from the engine
 * @returns {z.infer<typeof StreamEventSchema>} The validated event
 * @throws {z.ZodError} When the event does not match the schema
 */
export function validateStreamEvent(event) {
	return StreamEventSchema.parse(event);
}
