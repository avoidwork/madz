# Tasks

## 1. Implement the guard

- [ ] 1.1 Add a guard in `mcpAuthImpl` in `src/tools/mcp/index.js` before invoking `authFn` that returns `{ server, status: "error", message: "MCP server has no URL to run the OAuth flow from." }` when `provider.options?.serverUrl` is missing, and verify the unit test `returns a graceful error when the server has no URL` passes.

## 2. Update tests

- [ ] 2.1 Add a unit test in `tests/unit/tools/mcp.test.js` that invokes `mcpAuthImpl` with a provider lacking `serverUrl` and asserts a graceful error is returned rather than an exception, and verify it passes.
- [ ] 2.2 Update the existing `mcpAuthImpl` test fixtures that exercise the `authFn` flow to carry a `serverUrl`, and verify the `mcpAuthImpl` describe block passes.

## 3. Verify

- [ ] 3.1 Run `npm run test` and confirm the unit tests pass with no regressions.
- [ ] 3.2 Run lint/format and confirm no errors.
