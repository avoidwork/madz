/**
 * Web stream adapter — folds madz LangGraph stream events into the
 * `{ messages, values, subagents }` shape consumed by the `@langchain/react`
 * `useStream` hook, so web frontends can render agent streams without custom
 * stream parsing.
 *
 * The adapter is pure and framework-free: every fold returns a new state
 * object (immutable, React-friendly) and no function depends on React or the
 * DOM. Event inputs mirror the shapes already processed by
 * `src/stream/consume.js` (`[namespace, mode, payload]` tuples) and
 * `src/tui/subagentStore.js` (`subagent_*` events).
 *
 * @see openspec/changes/archive — langchain-react-usestream-integration
 */

/** Maximum tool-call records retained per subagent (mirrors subagentStore). */
const MAX_TOOL_CALLS = 200;

/**
 * Create an empty adapter state.
 * @returns {Object} The initial state: `{ messages: [], values: { todos: {},
 *   subagentStatus: {} }, subagents: {}, done: false }`.
 */
export function createStreamAdapterState() {
	return {
		messages: [],
		values: {
			todos: {},
			subagentStatus: {},
		},
		subagents: {},
		done: false,
	};
}

/**
 * Join a stream namespace array into a stable key.
 * @param {string[]} namespace - The namespace array (e.g. `["task:<uuid>"]`).
 * @returns {string} The namespace joined with `/`, or an empty string.
 */
export function namespaceKey(namespace) {
	return Array.isArray(namespace) ? namespace.join("/") : "";
}

/**
 * Append a message to the state's message list immutably.
 * @param {Object[]} messages - The current message list.
 * @param {Object} message - The message to append.
 * @returns {Object[]} A new message list.
 */
function appendMessage(messages, message) {
	return [...messages, message];
}

/**
 * Fold a `messages`-mode stream event into the state.
 * @param {Object} state - The current adapter state.
 * @param {Object} payload - The message payload: `{ type, content, name,
 *   toolCalls, id }`.
 * @returns {Object} A new state with the message appended.
 */
function foldMessageEvent(state, payload) {
	if (!payload || typeof payload !== "object") return state;
	const type = payload.type;
	if (type !== "human" && type !== "ai" && type !== "tool" && type !== "system") return state;
	const message = {
		id: payload.id,
		type,
		content: typeof payload.content === "string" ? payload.content : "",
		...(payload.name != null ? { name: payload.name } : {}),
		...(Array.isArray(payload.toolCalls) ? { toolCalls: payload.toolCalls } : {}),
	};
	return { ...state, messages: appendMessage(state.messages, message) };
}

/**
 * Fold a `tools`-mode stream event into the state as a tool message.
 * @param {Object} state - The current adapter state.
 * @param {Object} payload - The tool payload: `{ name, content, id }`.
 * @returns {Object} A new state with the tool message appended.
 */
function foldToolEvent(state, payload) {
	if (!payload || typeof payload !== "object") return state;
	const name = typeof payload.name === "string" ? payload.name : undefined;
	if (name == null) return state;
	const message = {
		id: payload.id,
		type: "tool",
		name,
		content: typeof payload.content === "string" ? payload.content : "",
	};
	return { ...state, messages: appendMessage(state.messages, message) };
}

/**
 * Fold a single stream event into the adapter state.
 *
 * Accepts `[namespace, mode, payload]` tuples (the shape `src/stream/consume.js`
 * processes) and terminal events (`{ type: "done" }` / `{ type: "error" }`).
 * Malformed, partial, or unrecognized events leave the state unchanged and
 * never throw. Events arriving after the terminal event are ignored.
 *
 * @param {Object} state - The current adapter state.
 * @param {unknown} event - A stream event tuple or terminal event object.
 * @returns {Object} A new state (or the same state when the event is ignored).
 */
export function foldStreamEvent(state, event) {
	if (state.done) return state;
	if (!Array.isArray(event) || event.length < 2) return state;
	const [, mode, payload] = event;
	if (mode === "messages") return foldMessageEvent(state, payload);
	if (mode === "tools") return foldToolEvent(state, payload);
	if (mode === "done" || mode === "error") return { ...state, done: true };
	return state;
}

/**
 * Fold a terminal event object into the adapter state.
 * @param {Object} state - The current adapter state.
 * @param {Object} event - A terminal event: `{ type: "done" | "error" }`.
 * @returns {Object} A new state marked done, or the same state when ignored.
 */
export function foldTerminalEvent(state, event) {
	if (state.done) return state;
	if (!event || typeof event !== "object") return state;
	if (event.type !== "done" && event.type !== "error") return state;
	return { ...state, done: true };
}

/**
 * Merge a todo update into the todos projection with merge-by-id semantics.
 * @param {Object} todos - The current todos projection keyed by todo id.
 * @param {Object} update - The todo update: `{ id, content, status }`.
 * @returns {Object} A new todos projection.
 */
export function projectTodos(todos, update) {
	if (!update || typeof update !== "object") return todos;
	const id = update.id;
	if (typeof id !== "string" || id === "") return todos;
	const entry = todos[id];
	const next = {
		...(entry && typeof entry === "object" ? entry : {}),
	};
	if (typeof update.content === "string") next.content = update.content;
	if (typeof update.status === "string") next.status = update.status;
	return { ...todos, [id]: next };
}

/**
 * Fold todo update events into the todos projection.
 * @param {Object} state - The current adapter state.
 * @param {unknown} event - A todo event: `{ type: "todo", todo: { id, ... } }`
 *   or `{ type: "todos", todos: [{ id, ... }] }`.
 * @returns {Object} A new state with the merged todos projection.
 */
export function foldTodoEvent(state, event) {
	if (state.done) return state;
	if (!event || typeof event !== "object") return state;
	if (event.type === "todo" && event.todo) {
		return {
			...state,
			values: { ...state.values, todos: projectTodos(state.values.todos, event.todo) },
		};
	}
	if (event.type === "todos" && Array.isArray(event.todos)) {
		let todos = state.values.todos;
		for (const todo of event.todos) todos = projectTodos(todos, todo);
		return { ...state, values: { ...state.values, todos } };
	}
	return state;
}

/**
 * Fold a subagent status event into the subagent-status projection.
 * @param {Object} state - The current adapter state.
 * @param {unknown} event - A status event: `{ namespace, status }`.
 * @returns {Object} A new state with the merged subagent-status projection.
 */
export function foldSubagentStatusEvent(state, event) {
	if (state.done) return state;
	if (!event || typeof event !== "object") return state;
	const key = namespaceKey(event.namespace);
	const status = event.status;
	if (key === "" || (status !== "running" && status !== "done" && status !== "error")) return state;
	return {
		...state,
		values: {
			...state.values,
			subagentStatus: { ...state.values.subagentStatus, [key]: status },
		},
	};
}

/**
 * Ensure a subagent entry exists for the given namespace key.
 * @param {Object} subagents - The subagent snapshot map.
 * @param {string} key - The namespace key.
 * @returns {Object} The subagent entry (created if absent).
 */
function ensureSubagent(subagents, key) {
	if (!subagents[key]) {
		subagents[key] = {
			namespace: key,
			segments: [],
			toolCalls: [],
			subagentType: undefined,
			description: undefined,
			status: "running",
			startedAt: Date.now(),
		};
	}
	return subagents[key];
}

/**
 * Fold a single `subagent_*` event into the adapter state, producing a
 * `SubagentDiscoverySnapshot`-compatible subagent map. Mirrors the state model
 * of `src/tui/subagentStore.js`: entries track type, description, status
 * (`running` → `done` | `error`), message/tool segments, and tool calls.
 *
 * Malformed or partial events (missing namespace, unknown type) leave the
 * snapshot unchanged and never throw.
 *
 * @param {Object} state - The current adapter state.
 * @param {unknown} event - A `subagent_*` event carrying `namespace` and
 *   `type` (`subagent_message`, `subagent_reasoning`, `subagent_tool`,
 *   `subagent_tool_start`, `subagent_tool_end`, `subagent_done`,
 *   `subagent_error`).
 * @returns {Object} A new state (or the same state when the event is ignored).
 */
export function foldSubagentEvent(state, event) {
	if (!event || typeof event !== "object") return state;
	const key = namespaceKey(event.namespace);
	if (key === "") return state;
	const type = event.type;
	const known = [
		"subagent_message",
		"subagent_reasoning",
		"subagent_tool",
		"subagent_tool_start",
		"subagent_tool_end",
		"subagent_done",
		"subagent_error",
	];
	if (!known.includes(type)) return state;

	const next = { ...state, subagents: { ...state.subagents } };
	const entry = { ...ensureSubagent(next.subagents, key) };
	let segments = entry.segments;
	let toolCalls = entry.toolCalls;
	const subagentType =
		typeof event.subagentType === "string" ? event.subagentType : entry.subagentType;
	const description = typeof event.description === "string" ? event.description : entry.description;
	let status = entry.status;

	switch (type) {
		case "subagent_message":
		case "subagent_reasoning": {
			const text = event.data?.text || event.text || "";
			if (text) {
				segments = [
					...segments,
					{ type: type === "subagent_message" ? "message" : "reasoning", content: text },
				];
			}
			break;
		}
		case "subagent_tool": {
			const text = event.data?.text || event.text || "";
			const name = event.data?.name || event.name || "";
			if (text) segments = [...segments, { type: "tool", content: text, name }];
			break;
		}
		case "subagent_tool_start": {
			toolCalls = [
				...toolCalls,
				{ name: event.name, input: event.data?.input, status: "running" },
			].slice(-MAX_TOOL_CALLS);
			break;
		}
		case "subagent_tool_end": {
			let idx = -1;
			for (let i = toolCalls.length - 1; i >= 0; i--) {
				if (toolCalls[i].status === "running" && toolCalls[i].name === event.name) {
					idx = i;
					break;
				}
			}
			if (idx === -1) {
				toolCalls = [
					...toolCalls,
					{ name: event.name, output: event.data?.output, status: "done" },
				].slice(-MAX_TOOL_CALLS);
			} else {
				toolCalls = toolCalls.map((call, i) =>
					i === idx ? { ...call, output: event.data?.output, status: "done" } : call,
				);
			}
			break;
		}
		case "subagent_done":
			status = "done";
			break;
		case "subagent_error":
			status = "error";
			break;
		default:
			break;
	}

	next.subagents[key] = { ...entry, segments, toolCalls, subagentType, description, status };
	return next;
}

/**
 * Build a `SubagentDiscoverySnapshot`-compatible snapshot from the state.
 * @param {Object} state - The current adapter state.
 * @returns {Object} The snapshot: `{ subagents: Record<key, entry> }`.
 */
export function createSubagentSnapshot(state) {
	const subagents = {};
	for (const [key, entry] of Object.entries(state.subagents)) {
		subagents[key] = {
			...entry,
			segments: [...entry.segments],
			toolCalls: [...entry.toolCalls],
		};
	}
	return { subagents };
}
