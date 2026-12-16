# Tasks

## 1. Tool Module

- [ ] 1.1 Create `src/tools/codeInterpreter/index.js` exporting `CodeInterpreterToolSchema`, `codeInterpreterImpl`, and a `codeInterpreter` `tool()` instance using `@langchain/quickjs` `ReplSession` and `formatReplResult`, and verify the module imports cleanly and the schema validates valid input and rejects invalid input.
- [ ] 1.2 Enforce a per-call execution timeout (default 5000ms) via `ReplSession.eval(code, timeoutMs)` and a `maxResultChars` output cap, and verify a long-running eval is bounded and oversized output is truncated.

## 2. Registration

- [ ] 2.1 Register `codeInterpreter` in `src/tools/index.js` (`TOOL_PERMISSIONS`, `TOOL_CLASSIFICATIONS`, `TOOLS` map) and verify `buildToolConfig()` includes it when the required permissions are enabled and omits it otherwise.

## 3. Tests

- [ ] 3.1 Add unit tests in `tests/unit/tools/codeInterpreter/` covering the schema, execution, timeout, and output cap, and verify they pass under `node --test`.
