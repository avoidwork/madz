# WEB STREAMING

How web frontends consume madz agent streams, including the LangGraph-protocol
channel that `@langchain/react`'s `useStream` hook consumes.

For the internal streaming pipeline (segments, coalescing, block identity), see
[STREAMING.md](STREAMING.md). For the AG-UI protocol endpoint, see the
`agui-event-streaming` capability in `openspec/specs/`.

## Endpoints

The AG-UI routes are a route family on the consolidated woodland-based web server (`webRelay.agui.enabled: true` in `config.yaml`, served on `webRelay.port`), exposing:

| Endpoint | Protocol | Purpose |
|----------|----------|---------|
| `POST /agui` | AG-UI events | AG-UI-compatible frontends |
| `POST /agui/stream` | LangGraph stream parts | `@langchain/react` `useStream` clients |
| `GET /agui/health` | JSON | Health check with active connection count |

Both stream endpoints share the same CORS allowlist (`webRelay.agui.allowedOrigins`)
and connection rate limit (`webRelay.agui.maxConnections`). The LangGraph channel can
be disabled independently with `webRelay.agui.streamEnabled: false` (default `true`);
when disabled, `POST /agui/stream` returns 404.

## `POST /agui/stream` contract

**Request body:**

```json
{
  "message": "user text",
  "threadId": "optional-thread-id",
  "runId": "optional-run-id"
}
```

Or, to resume an interrupted run: `{ "resume": <resume payload> }`.

**Response:** an SSE stream. Every frame carries a monotonically increasing
numeric `id:` field (for gap detection and reconnection) and a `data:` field
holding one LangGraph stream part:

```
id: 1
data: {"type":"metadata","threadId":"...","runId":"..."}

id: 2
data: {"type":"values","values":{"todos":["task1"]}}

id: 3
data: {"type":"messages","messages":[{"type":"ai","content":"Hello","id":"m1"}]}

id: 4
data: {"type":"custom","event":"subagents","data":{"subagents":[...]}}

id: 5
data: {"type":"updates","updates":[{"op":"replace","path":"/todos","value":[...]}]}

id: 6
data: {"type":"end","data":{"content":"...","interrupted":false}}
```

### Stream parts

| Part | When | Payload |
|------|------|---------|
| `metadata` | Once, first | `threadId`, `runId` |
| `values` | Run start, when state exists | Full custom state snapshot |
| `messages` | Per text delta | `messages: [{ type: "ai", content, id }]` |
| `updates` | After the run, when state changed | JSON Patch (RFC 6902 subset) operations |
| `custom` | Various | See below |
| `end` | Terminal | `content`, `interrupted` |
| `error` | Terminal, on failure | `message` |

### Custom events

| `event` | Payload |
|---------|---------|
| `subagents` | `{ subagents: [{ id, subagentType, description, status }] }` — the discovery snapshot; `status` is `running`, `completed`, or `error` |
| `reasoning` | `{ text }` |
| `tool_start` / `tool_end` | `{ name, input }` / `{ name, output }` |
| `tool_result` | `{ name, text }` |
| `interrupt` | `{ kind: "clarify" \| "toolApproval", question, choices, actionRequests, reviewConfigs, interruptId }` |
| `async_subagent_notification` | `{ text, data }` |
| `raw` | `{ chunk }` — unknown internal event types, forwarded without failing the stream |

## `useStream` integration

`@langchain/react` and `@langchain/langgraph-sdk` are frontend-side packages —
install them in your React app, not in madz. Point the SDK's stream transport
at `POST /agui/stream` and consume the parts above:

```jsx
import { useStream } from "@langchain/react";

function MadzChat() {
  const stream = useStream({
    assistantId: "madz",
    apiUrl: "http://localhost:3000",
    threadId: "my-thread",
  });

  // Messages: stream.messages holds the streamed assistant output.
  // Subagents: fold `subagents` custom events into your own state, keyed by id.
  // Custom state: `values` gives the snapshot; apply `updates` patches to it.

  return (
    <div>
      {stream.messages.map((m) => (
        <p key={m.id}>{m.content}</p>
      ))}
    </div>
  );
}
```

Subagent discovery: each `subagents` custom event carries the full snapshot —
replace your local copy with `event.data.subagents` rather than merging, since
the server is the source of truth for status transitions.

## Run continuation (`src/run/`)

Runs execute independently of client connections. `RunManager` tracks each run
(`pending` → `running` → `completed` / `failed` / `cancelled`), buffers its
events in a `StreamBuffer` (default capacity 1000, completed runs retained for
1 hour), and fans events out to observers via `ObserverRegistry`. A dropped
client can reconnect with a single-use token from `ReconnectHandler` (30-second
TTL, hashed at rest, max 5 attempts) and replay from the buffer with
exponential backoff plus jitter. **Status: module implemented; production
wiring pending** — the AG-UI server does not yet route through `RunManager`.

## Security

- **CORS:** the server only sets `Access-Control-Allow-Origin` for origins in
  `agui.allowedOrigins`. Configure it explicitly; do not use `*`.
- **No credentials in stream payloads:** authentication happens at the server's
  edge (reverse proxy / network policy); stream events never carry secrets.
- **Rate limiting:** `agui.maxConnections` caps concurrent streams; excess
  requests get 429.
- **XSS:** stream content is untrusted text — render it through your framework's
  escaping (React does this by default); never inject it as raw HTML.