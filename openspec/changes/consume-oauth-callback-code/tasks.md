# Tasks

## 1. Consume the captured callback code

- [ ] 1.1 Import `readResponseStore` from `../../mcp/authProvider.js` in `src/tools/mcp/index.js` and verify the import resolves
- [ ] 1.2 In `mcpAuthImpl`, read the captured code via `readResponseStore()` in the pending-flow and final branches, and when a captured code is present call the SDK `auth` with `authorizationCode` (reusing the existing `code` branch logic) then `_stopCallbackServer()` on success; verify the existing `mcpAuthImpl` unit tests still pass
- [ ] 1.3 Update the pending-flow and final-branch messages to instruct the user to open the authorization URL in the browser only (no paste-back); verify the messages no longer contain "paste the callback URL back"

## 2. Regression test

- [ ] 2.1 Add a regression test in `tests/unit/tools/mcp.test.js` verifying a captured callback code is consumed from `readResponseStore()` and exchanged for tokens without requiring the user to paste the URL back; verify the test passes

## 3. Verification

- [ ] 3.1 Run `npm run test` and verify all tests pass
- [ ] 3.2 Run `npm run coverage` and verify coverage is maintained

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
