# Proposal

## Why

Agents often need to run code (compute, transform, verify) without a full sandbox or external service. A lightweight, in-process interpreter gives the agent autonomy to write and execute code while keeping context usage controlled. This mirrors deepagentsjs's QuickJS-based code interpreter, which lets agents compose tools, manage state, and control what reaches model context without the overhead of a full sandbox.

## What Changes

- Add a new `codeInterpreter` tool under `src/tools/codeInterpreter/` with a Zod schema and impl function.
- Use the existing `@langchain/quickjs` dependency (already in package.json) as the sandboxed JS/TS runtime via `ReplSession`.
- Register the tool in `src/tools/index.js` (`TOOL_PERMISSIONS`, `TOOL_CLASSIFICATIONS`, `TOOLS` map) with appropriate permissions.
- Enforce a per-call execution timeout (default 5000ms) and a context/output cap (max result chars), and validate all input via Zod.
- Add unit tests in `tests/unit/tools/codeInterpreter/`.

## Capabilities

### New Capabilities
- `code-interpreter`: A sandboxed, in-process JavaScript/TypeScript interpreter tool that lets an agent write and execute code in an isolated QuickJS WASM runtime, with per-call execution timeout, output/context caps, and input validation.

### Modified Capabilities
<!-- None. This introduces a new capability; no existing spec-level behavior changes. -->

## Impact

- **New file**: `src/tools/codeInterpreter/index.js` — the tool, impl, and Zod schema.
- **Modified**: `src/tools/index.js` — register the tool in `TOOL_PERMISSIONS`, `TOOL_CLASSIFICATIONS`, and `TOOLS`.
- **New tests**: `tests/unit/tools/codeInterpreter/` — schema validation, execution, timeout, output cap, registration.
- **Dependency**: `@langchain/quickjs` (already present, no new dependency).
- **Distinct from** the existing `src/tools/code/` tool, which is vector-based semantic code search and is left untouched.
