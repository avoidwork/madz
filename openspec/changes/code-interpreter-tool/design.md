# Design

## Context

See proposal.md - Why. The madz harness already ships `@langchain/quickjs` (v0.6.7) as a dependency, which wraps QuickJS (WASM) in a `ReplSession` class that evaluates JavaScript in isolation with a per-eval execution budget, a memory/stack limit, and a bounded result cap. The existing `src/tools/code/` tool is vector-based semantic code search and is not an interpreter; the new tool is additive and must not reuse that directory.

## Goals / Non-Goals

**Goals:**
- Provide a `codeInterpreter` tool that executes agent-supplied JavaScript in a sandboxed, in-process runtime.
- Enforce a per-call execution timeout and a bounded output/context cap.
- Validate all input through a Zod schema.
- Register the tool in `src/tools/index.js` with appropriate permissions and agent-type classifications.

**Non-Goals:**
- Replacing the existing vector-based `code` search tool.
- Providing a full OS-level sandbox (Docker/VM).
- Supporting non-JavaScript languages.

## Decisions

- **Runtime: `@langchain/quickjs` `ReplSession`.** It is already a project dependency, is in-process and lightweight, and provides `eval(code, timeoutMs)` with a built-in execution budget plus `maxResultChars` for output capping. Alternatives considered: adding `quickjs-emscripten` directly (rejected — `@langchain/quickjs` already wraps it and provides the REPL transform pipeline and result formatting), and a full Docker/VM sandbox (rejected as too heavy for a lightweight in-process need).
- **Tool structure mirrors `src/tools/code/code.js`.** Export a Zod schema (`CodeInterpreterToolSchema`), an impl (`codeInterpreterImpl`), and a LangChain `tool()` instance named `codeInterpreter`. This keeps the registry wiring consistent with existing tools.
- **Per-call timeout and output cap.** The impl passes a configurable `executionTimeoutMs` (default 5000ms) to `ReplSession.eval()` and configures the session with a `maxResultChars` cap, then formats the result with `formatReplResult`. The session is created per invocation (or keyed by a session id) and disposed after use to avoid leaking the WASM runtime.
- **Registration.** Add `codeInterpreter` to `TOOL_PERMISSIONS` (with `filesystem:read` and `filesystem:write`), `TOOL_CLASSIFICATIONS` (for coding/debug/code-review/search/research/testing/performance/documentation/security-audit agent types), and the `TOOLS` map. `buildToolConfig()` registers it via the default case when the required permissions are enabled.

## Risks / Trade-offs

- [WASM runtime lifecycle] → Create and dispose the `ReplSession` per invocation, and call `ReplSession.clearCache()`/`resetSharedModule()` in tests to isolate module state between test files.
- [Infinite loop blocking the event loop] → The execution timeout passed to `ReplSession.eval()` bounds guest execution; without it a synchronous infinite loop would block the event loop.
- [Context blowup from large output] → The `maxResultChars` cap bounds the output returned to the model.
- [Name collision with existing `code` tool] → The new tool is named `codeInterpreter`, distinct from `code`, and is registered under its own key.

## Migration Plan

No migration required — the tool is additive. Rollback is a revert of the feature branch.

## Open Questions

None.
