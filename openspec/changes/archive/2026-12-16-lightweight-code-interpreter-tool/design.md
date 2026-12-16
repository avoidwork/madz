# Design

## Context

See proposal.md - Why. madz already depends on `@langchain/quickjs` (0.6.7) as a sandboxed JS/TS REPL for deepagents. The existing `src/tools/code/` tool is vector-based semantic code search and is unrelated. The new `codeInterpreter` tool is a first-class madz tool that wraps the QuickJS runtime directly, without the deepagents middleware.

## Goals / Non-Goals

**Goals:**
- Provide a `codeInterpreter` tool that executes JS/TS in an isolated QuickJS WASM runtime.
- Enforce a per-call execution timeout and a context/output cap.
- Validate input via Zod and return structured results.
- Register the tool in `src/tools/index.js` gated by sandbox permissions.

**Non-Goals:**
- Bridging host filesystem or network access into the guest runtime.
- Exposing arbitrary madz tools inside the guest (PTC).
- Modifying the existing `src/tools/code/` vector search tool.
- A full Docker/VM sandbox.

## Decisions

**Use `@langchain/quickjs` `ReplSession` directly.** The `ReplSession` class provides `getOrCreate(id, options)` and `eval(code, timeoutMs)`, returning a `ReplResult` with `{ ok, value, error, logs, logsDroppedChars }`. It runs code in an isolated QuickJS WASM context with no `require`/`import`/`fetch`/host filesystem access, and its AST transform pipeline strips TypeScript syntax. This avoids a new dependency and matches the lightweight in-process need. Alternatives considered: a full Docker/VM sandbox (rejected as too heavy); reusing the existing `code` tool (rejected — it is vector search, not an interpreter).

**Session isolation and state.** Each invocation uses a session id (defaulting to a per-call unique id) so state persists across calls within a session but sessions are isolated from each other. The session is disposed after the call to free the WASM runtime.

**Timeout and output cap.** The impl passes `timeoutMs` (default 5000) to `eval`, and configures `maxResultChars` on the session to cap output. Both are validated by the Zod schema.

**Structured results.** The impl returns `{ ok: true, data }` on success and `{ ok: false, error }` on validation or runtime failure, never throwing. This matches the convention used by other madz tools (e.g. `json`).

**Registration.** The tool is registered in `TOOL_PERMISSIONS` (gated by `filesystem:read` and `filesystem:write`), `TOOL_CLASSIFICATIONS` (coding, debug, research, code-review, testing, performance, documentation, security-audit), and the `TOOLS` map. `buildToolConfig` registers it when permissions are enabled.

## Risks / Trade-offs

- [Infinite loops block the event loop] → The per-call execution timeout aborts runaway code; the runtime's asyncify interrupt stops synchronous loops.
- [Large output floods model context] → The `maxResultChars` cap truncates output at capture time.
- [WASM runtime startup cost] → The runtime is lazily started on first eval and reused per session; sessions are disposed after use.
- [TypeScript edge cases] → The runtime's AST transform handles common TS; unsupported syntax returns a structured error rather than crashing the host.

## Migration Plan

No migration needed — this is a new additive tool. No existing behavior changes.

## Open Questions

None.
