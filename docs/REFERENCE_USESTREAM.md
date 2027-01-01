# `useStream` integration reference

Reference for consuming madz agent streams with the
[`@langchain/react`](https://www.npmjs.com/package/@langchain/react) v2.0
`useStream` hook — type-safe React hooks for messages, subagents, and custom
state.

This is documentation-grade reference material. It is **not** built or run by
the madz CI; the testable contract lives in the madz core package at
`src/web/streamAdapter.js` (with tests in `tests/unit/web/`). See
[WEB_STREAMING.md](./WEB_STREAMING.md) for the endpoint and event details.

## Setup

1. Install the client dependencies in your own frontend project (the madz
   core package does not depend on React tooling):

   ```bash
   npm install @langchain/react@^2.0 @langchain/langgraph-sdk react@19
   ```

2. Run a madz server that exposes the agent stream. The consolidated web
   server (`madz --mode serve` or `madz --mode agui` with `webRelay.agui`
   enabled) serves the stream endpoints on one port. The stream events are
   the same LangGraph events the core `src/stream/consume.js` processes.

3. Render the panel:

   ```jsx
   import { MadzStreamPanel } from "./MadzStreamPanel.jsx";

   <MadzStreamPanel assistantId="madz" threadId="my-thread" />;
   ```

## Hook usage — the three channels

`useStream({ assistantId, threadId })` returns a stream object with three
consumption channels:

| Channel | Contents | Source shape |
| --- | --- | --- |
| `stream.messages` | Streamed messages: text, tool calls, tool results | `{ id, type, content, name?, toolCalls? }` |
| `stream.subagents` | `SubagentDiscoverySnapshot`: `Record<namespaceKey, entry>` | `{ namespace, subagentType?, description?, status, segments, toolCalls, startedAt }` |
| `stream.values` | Custom state projections | `{ todos: Record<id, {content, status}>, subagentStatus: Record<key, status> }` |

The `MadzStreamPanel` component below is a complete rendering of all three.

## Subagent discovery

Subagent lifecycle events (spawn, update, completion) fold into snapshot
entries whose status transitions `running → done | error`, mirroring the
subagent state model of the TUI (`src/tui/subagentStore.js`). Entries are
keyed by namespace (e.g. `task:<uuid>`), so concurrent subagents render
independently:

```jsx
{Object.entries(stream.subagents ?? {}).map(([key, entry]) => (
  <li key={key} data-status={entry.status}>
    {entry.subagentType ?? key} — {entry.status}
  </li>
))}
```

## Custom state projections

The server derives custom projections from the same stream events the adapter
folds (`projectTodos`, `foldSubagentStatusEvent` in
`src/web/streamAdapter.js`): a todo list with merge-by-id semantics and a
subagent status map. Read them from `stream.values`:

```jsx
const { todos, subagentStatus } = stream.values ?? {};
```

## Reconnection

Reconnection mid-stream is handled by `@langchain/langgraph-sdk` (the SDK
under `useStream`), not by your component. The adapter ignores events that
arrive after a terminal event, so a resumed stream cannot corrupt already
finalized state.

## Security

- **CORS:** configure the madz server's CORS policy (`webRelay.agui.allowedOrigins`
  / `webRelay.agentProtocol.allowedOrigins`) to allow only your frontend's
  origin. Do not use a wildcard origin in production.
- **No credentials in stream payloads:** authentication happens at the
  server's auth layer (request headers/tokens). Stream events never carry
  credentials, tokens, or other secrets — never render or log raw payloads
  assuming they are safe to expose.
- **XSS prevention:** message content is model- or tool-generated and must be
  treated as untrusted. Render it as text (React's default escaping) — never
  via `dangerouslySetInnerHTML` — and sanitize any markdown/HTML pipeline
  before rendering.

## Dependencies

- `@langchain/react` v2.0+ — official React streaming hooks (`useStream`)
- `@langchain/langgraph-sdk` — client SDK for stream consumption (used by
  `useStream` internally; reconnection handling)
- `react` / `react-dom` 19

## Component reference — `MadzStreamPanel`

```jsx
/**
 * MadzStreamPanel — example React component demonstrating `useStream`
 * integration with a madz agent stream.
 *
 * Shows the three consumption channels:
 *   - `stream.messages`  — streamed messages (text + tool calls)
 *   - `stream.subagents` — SubagentDiscoverySnapshot (live subagent state)
 *   - `stream.values`    — custom state projections (todos, subagent status)
 *
 * The stream is produced by a madz server exposing the Agent Protocol /
 * AG-UI endpoint; the client-side shapes match `src/web/streamAdapter.js`
 * in the madz repository. This component is documentation-grade example
 * code — it is not built or run by the madz CI.
 */

import { useStream } from "@langchain/react";

/**
 * @typedef {Object} TodoProjection
 * @property {string} content
 * @property {"pending" | "in_progress" | "completed"} status
 */

/**
 * @typedef {Object} CustomState
 * @property {Record<string, TodoProjection>} todos
 * @property {Record<string, "running" | "done" | "error">} subagentStatus
 */

/**
 * @typedef {Object} SubagentEntry
 * @property {string} namespace
 * @property {string} [subagentType]
 * @property {string} [description]
 * @property {"running" | "done" | "error"} status
 */

/**
 * Render a madz agent conversation with live subagent discovery and custom
 * state projections.
 *
 * @param {Object} props
 * @param {string} props.assistantId - The deployed madz agent id.
 * @param {string} props.threadId - The LangGraph thread to stream.
 * @returns {JSX.Element} The panel.
 */
export function MadzStreamPanel({ assistantId, threadId }) {
	// useStream connects to the madz server's stream endpoint and keeps
	// messages, values, and subagents in sync as events arrive. Reconnection
	// mid-stream is handled by the SDK — see "Reconnection" above.
	const stream = useStream({
		assistantId,
		threadId,
		// The server authenticates the request; no credentials ever appear
		// in stream payloads (see "Security" above).
	});

	return (
		<div className="madz-panel">
			<section aria-label="messages">
				<h2>Conversation</h2>
				{stream.messages.map((message, i) => (
					<article key={message.id ?? i}>
						<strong>{message.type}</strong>
						<p>{typeof message.content === "string" ? message.content : ""}</p>
						{Array.isArray(message.toolCalls) &&
							message.toolCalls.map((call, j) => (
								<code key={j}>{call.name}</code>
							))}
					</article>
				))}
			</section>

			<section aria-label="subagents">
				<h2>Subagents</h2>
				{/* stream.subagents is a SubagentDiscoverySnapshot: a map of
				    namespace key -> entry, mirroring src/tui/subagentStore.js */}
				{Object.entries(stream.subagents ?? {}).map(([key, entry]) => (
					/** @type {SubagentEntry} */
					<li key={key} data-status={entry.status}>
						{entry.subagentType ?? entry.namespace} — {entry.status}
						{entry.description ? `: ${entry.description}` : ""}
					</li>
				))}
			</section>

			<section aria-label="state">
				<h2>Custom state</h2>
				{/* stream.values carries the custom projections derived by the
				    server from the same stream events (see streamAdapter.js) */}
				<ul>
					{Object.entries(/** @type {CustomState} */ (stream.values ?? {}).todos ?? {}).map(
						([id, todo]) => (
							<li key={id} data-status={todo.status}>
								{todo.content}
							</li>
						)
					)}
				</ul>
			</section>

			{stream.isLoading && <p aria-live="polite">Streaming…</p>}
		</div>
	);
}
```