# madz-web — `useStream` integration example

Example web frontend showing how to consume madz agent streams with the
[`@langchain/react`](https://www.npmjs.com/package/@langchain/react) v2.0
`useStream` hook — type-safe React hooks for messages, subagents, and custom
state.

This is documentation-grade example code. It is **not** built or run by the
madz CI; the testable contract lives in the madz core package at
`src/web/streamAdapter.js` (with tests in `tests/unit/web/`).

## Setup

1. Install the example's own dependencies (this example declares them; the
   madz core package does not depend on React tooling):

   ```bash
   cd madz-web
   npm install   # @langchain/react ^2.0, @langchain/langgraph-sdk, react 19
   ```

2. Run a madz server that exposes the agent stream (Agent Protocol server or
   AG-UI endpoint). The stream events are the same LangGraph events the core
   `src/stream/consume.js` processes.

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

See `MadzStreamPanel.jsx` for a complete rendering of all three.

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

- **CORS:** configure the madz server's CORS policy to allow only your
  frontend's origin. Do not use a wildcard origin in production.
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