# Tasks

## 1. Redesign the mcp tool schema and dispatch

- [x] 1.1 Define `McpToolSchema` as a single flat zod object with `action` (enum `["list", "tokens"]`) and `server` (optional string), with `superRefine` enforcing that `server` is required when `action === "tokens"`. Verify `McpToolSchema.safeParse({action:"list"})` succeeds, `McpToolSchema.safeParse({action:"list", server:"x"})` succeeds, and `McpToolSchema.safeParse({action:"tokens"})` fails.
- [x] 1.2 Refactor `mcpImpl` to branch on `action`: `tokens` → `mcpTokensImpl`, otherwise → `mcpListImpl`. Move the existing enumeration logic into `mcpListImpl` unchanged. Verify existing `tests/unit/tools/mcp.test.js` enumeration tests still pass.
- [x] 1.3 Update the `mcp` tool `description` to document both `list` and `tokens` actions. Verify the description text references both actions.

## 2. Implement the tokens action

- [x] 2.1 Implement `mcpTokensImpl(input, options)` that reads the token store from `options.tokenStorePath` (default `memory/mcp_auth.json`) keyed by `input.server`, and reports token presence, access-token validity (not expired), the access token value, refresh-token presence, and `expires_at`/`expires_in` when available. Verify it returns a structured result for a valid token.
- [x] 2.2 Handle edge cases in `mcpTokensImpl`: no token in store, expired token, missing server entry, malformed/missing token store. Verify each returns a graceful result without throwing.
- [x] 2.3 Wire the token store path through `src/tools/index.js` so `mcpImpl` receives `tokenStorePath` in its runtime options. Verify the `mcp` tool registration passes the path.

## 3. Tests

- [x] 3.1 Add unit tests for `McpToolSchema` covering `action: "list"` with and without `server`, and `action: "tokens"` requiring `server`. Verify the schema tests pass.
- [x] 3.2 Add unit tests for `mcpTokensImpl` covering valid token, no token, expired token, missing server entry, and malformed token store, using an injected temp token store path. Verify the tests pass.
- [x] 3.3 Update existing `tests/unit/tools/mcp.test.js` enumeration tests to invoke `mcpImpl` with `action: "list"` (and confirm the no-`action` default still enumerates). Verify all tests pass.

## 4. Verification

- [x] 4.1 Run `npm run test` and confirm the full suite passes.
- [x] 4.2 Run `npm run lint` and confirm no lint errors.
- [x] 4.3 Run `npm run coverage` and confirm line coverage is maintained.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
