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
 * in the madz repository. This file is documentation-grade example code —
 * it is not built or run by the madz CI.
 *
 * @see madz-web/README.md for the full integration guide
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
	// mid-stream is handled by the SDK — see README "Reconnection".
	const stream = useStream({
		assistantId,
		threadId,
		// The server authenticates the request; no credentials ever appear
		// in stream payloads (see README "Security").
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