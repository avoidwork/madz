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

For the complete list of routes the server exposes — beyond the AG-UI family — see
[Web Server Routes](#web-server-routes).

## Web Server Routes

Every HTTP and WebSocket path served by the consolidated woodland-based web server
(`webRelay`), grouped by route family. Verified against the handlers: `src/web/sshServer.js`,
`src/web/sandboxApi.js`, `src/web/aguiServer.js`, and `src/agentProtocol/server.js`.
When a route changes in code, update this table.

| Path | Method | Family | Purpose | Auth | Enabled by |
|------|--------|--------|---------|------|------------|
| `/` (and any static path) | GET | Static | Sandbox IDE UI and terminal frontend served from `web/` (air-gapped, no CDN) | None | `webRelay.enabled` |
| `/ws` | WebSocket | SSH terminal relay | Browser terminal sessions (local PTY; `?cols=&rows=` clamped; JSON `resize` control frames) | Origin check | `webRelay.enabled` |
| `/ws/sandbox` | WebSocket | Sandbox IDE | Live sandbox file-event broadcast stream | Origin check | `webRelay.enabled` |
| `/api/sandbox/files` | GET | Sandbox IDE | Recursive file tree listing (JSON) | None | `webRelay.enabled` |
| `/api/sandbox/file` | GET | Sandbox IDE | File content read (`?path=<relative>`, 1 MB cap) | Path validation | `webRelay.enabled` |
| `/api/sandbox/diff` | GET | Sandbox IDE | `git diff HEAD` for a path (`?path=<relative>`, plain text) | Path validation | `webRelay.enabled` |
| `/agui` | OPTIONS | AG-UI | CORS preflight (204) | CORS allowlist | `webRelay.agui.enabled` |
| `/agui` | POST | AG-UI | AG-UI event stream (SSE) | CORS allowlist | `webRelay.agui.enabled` |
| `/agui/stream` | POST | AG-UI | LangGraph-protocol stream channel (SSE, monotonic ids) | CORS allowlist | `webRelay.agui.enabled` + `streamEnabled` |
| `/agui/health` | GET | AG-UI | Health check with active connection count | None | `webRelay.agui.enabled` |
| `/ok` | GET | Agent Protocol | Liveness probe (active run count) | None | `webRelay.agentProtocol.enabled` |
| `/ok`, `/assistants`, `/threads`, `/store/items`, `/store/items/search` | OPTIONS | Agent Protocol | CORS preflight (204) | CORS allowlist | `webRelay.agentProtocol.enabled` |
| `/runs/wait` | POST | Agent Protocol | Blocking agent run (JSON result) | Bearer + member | `webRelay.agentProtocol.enabled` |
| `/runs/stream` | POST | Agent Protocol | Streaming agent run (SSE) | Bearer + member | `webRelay.agentProtocol.enabled` |
| `/runs/{id}/status` | GET | Agent Protocol | Poll run state without streaming | Bearer | `webRelay.agentProtocol.enabled` |
| `/threads` | POST | Agent Protocol | Create a thread | Bearer + member | `webRelay.agentProtocol.enabled` |
| `/threads/{id}` | GET | Agent Protocol | Read a thread | Bearer + ownership | `webRelay.agentProtocol.enabled` |
| `/threads/{id}` | PATCH | Agent Protocol | Patch a thread | Bearer + member + ownership | `webRelay.agentProtocol.enabled` |
| `/threads/{id}` | DELETE | Agent Protocol | Delete a thread | Bearer + admin + ownership | `webRelay.agentProtocol.enabled` |
| `/threads/{id}/state` | GET | Agent Protocol | Read the thread's latest checkpoint state | Bearer + ownership | `webRelay.agentProtocol.enabled` |
| `/threads/{id}/state` | POST | Agent Protocol | Write checkpoint state to the thread | Bearer + member + ownership | `webRelay.agentProtocol.enabled` |
| `/assistants` | GET | Agent Protocol | Assistant discovery | Bearer | `webRelay.agentProtocol.enabled` |
| `/store/items` | POST | Agent Protocol | Store item write (namespace scoped per user) | Bearer + member | `webRelay.agentProtocol.enabled` |
| `/store/items/search` | POST | Agent Protocol | Store item search (namespace scoped per user) | Bearer | `webRelay.agentProtocol.enabled` |

Notes:

- WebSocket upgrades to any path other than `/ws` and `/ws/sandbox` are rejected with 404.
- Non-GET requests to `/api/sandbox/*` return 405; unknown `/api/sandbox/*` paths return 404.
- There is no `GET /threads` list route — `/threads` accepts POST only.
- The sandbox API and static/WS routes are always mounted when the server is enabled;
  the AG-UI and Agent Protocol families are opt-in via their own toggles.

### Auth model

Each family authenticates differently:

- **Static routes and WebSocket upgrades** — the `Origin` header must match an entry in
  `webRelay.allowedOrigins` (403 otherwise). This is the primary defense against
  cross-site WebSocket hijacking (CSWSH). Static asset serving itself carries no origin
  check; `/ws` additionally enforces the `webRelay.maxSessions` cap (429 beyond).
- **Sandbox IDE API** — no token authentication. `/api/sandbox/file` and
  `/api/sandbox/diff` validate the requested path against `sandbox.paths` (403 on
  violation); `/api/sandbox/files` lists the sandbox root.
- **AG-UI** — no token authentication. Access is gated only by the CORS allowlist
  (`webRelay.agui.allowedOrigins`) and the `maxConnections` rate limit; `GET /agui/health`
  is unauthenticated. Do not expose the server publicly without a reverse proxy or
  network policy in front of it.
- **Agent Protocol** — Bearer token authentication on every route except `GET /ok`, via
  the `Authorization: Bearer <token>` header. Credentials are configured under
  `webRelay.agentProtocol.auth` (see [CONFIGURATION.md](./CONFIGURATION.md)):
  - `apiKey` — legacy single key (user "default", role "admin").
  - `apiKeys` — multi-user keys, `userId:secret[:role];...` entries (timing-safe compare).
  - `jwtSecret` — HS256 JWT; identity from the `sub`/`user_id` claim, role from the
    `role` claim (default "member").

  Roles: `viewer` (read-only), `member` (state-changing operations), `admin`
  (deletion). Threads are owned by their creator; ownership is enforced with 404s before
  403s so denials never confirm thread existence. When no auth is configured, requests
  pass through as a single unconfigured identity and the server logs a startup warning —
  the default loopback bind is the only isolation.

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