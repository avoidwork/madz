# Tasks

## 1. Tool Implementation

- [ ] 1.1 Create `src/tools/codeInterpreter/index.js` exporting `codeInterpreter` (LangChain `tool()`), `codeInterpreterImpl`, and `CodeInterpreterToolSchema`, using `@langchain/quickjs` `ReplSession` for sandboxed execution, and verify the module imports without error
- [ ] 1.2 Implement the Zod schema validating `code` (required string), `timeoutMs` (optional positive int, default 5000), `maxResultChars` (optional positive int), and `sessionId` (optional string), and verify invalid input is rejected
- [ ] 1.3 Implement `codeInterpreterImpl` to execute code in a sandboxed session with timeout and output cap, returning structured `{ ok, data }` / `{ ok, error }` results, and verify a computation returns the correct result
- [ ] 1.4 Register the tool in `src/tools/index.js` (`TOOL_PERMISSIONS`, `TOOL_CLASSIFICATIONS`, `TOOLS` map) and verify `buildToolConfig` registers it when permissions are enabled

## 2. Tests

- [ ] 2.1 Add `tests/unit/tools/codeInterpreter/index.test.js` covering schema validation (valid, missing code, invalid options) and verify the schema tests pass
- [ ] 2.2 Add tests covering execution (computation, TypeScript, runtime error → structured error), timeout enforcement, and output cap, and verify the tests pass with `node --test`

## 3. Verification

- [ ] 3.1 Run `npm run lint` and verify it passes
- [ ] 3.2 Run the codeInterpreter unit tests and verify they pass

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
