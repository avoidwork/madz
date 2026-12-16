# Proposal

## Why

Agents often need to run code (compute, transform, verify) without a full sandbox or external service. A lightweight, in-process interpreter gives the agent autonomy to write and execute code while keeping context usage controlled. This mirrors deepagentsjs's QuickJS-based code interpreter, which lets agents compose tools, manage state, and control what reaches model context without the overhead of a full sandbox.

## What Changes

- Add a new `codeInterpreter` tool under `src/tools/codeInterpreter/` with a Zod schema and impl function.
- Use `@langchain/quickjs` (already a project dependency) as the lightweight sandboxed JS runtime to execute the agent's code in isolation.
- Register the tool in `src/tools/index.js` with appropriate permissions and agent-type classifications.
- Enforce a per-call execution timeout and a context/output cap, and validate all input.
- Add unit tests in `tests/unit/tools/codeInterpreter/`.
- Note: this is distinct from the existing `src/tools/code/` tool, which is semantic code search (vector), not code execution.

## Capabilities

### New Capabilities
- `code-interpreter`: A sandboxed, in-process JavaScript interpreter tool that lets an agent write and execute code in isolation, with a per-call execution timeout and a bounded output/context cap.

### Modified Capabilities
<!-- No existing capability's requirements change; the new tool is additive. -->

## Impact

- **New files**: `src/tools/codeInterpreter/index.js`, `tests/unit/tools/codeInterpreter/*.test.js`.
- **Modified files**: `src/tools/index.js` (register the tool in `TOOL_PERMISSIONS`, `TOOL_CLASSIFICATIONS`, and `TOOLS`).
- **Dependencies**: `@langchain/quickjs` (already present), `@langchain/core/tools`, `zod` (already present).
- **Non-goals**: Not a full Docker/VM sandbox; not a replacement for the existing vector-based `code` search tool.

## Non-goals

- Replacing the existing `src/tools/code/` vector-based semantic code search tool.
- Providing a full OS-level sandbox (Docker/VM) — the interpreter is in-process and lightweight.
- Supporting arbitrary non-JavaScript languages.
