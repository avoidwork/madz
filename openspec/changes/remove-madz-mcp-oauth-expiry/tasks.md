# Tasks

## 1. Fix the token store read

- [x] 1.1 Fix `mcpTokensImpl` in `src/tools/mcp/index.js` to read the token store via `store[server].tokens` (the shape `LangChainOAuthClientProvider._persistTokens` writes) instead of `entry.access_token` directly, and verify the `status` test in `tests/unit/tools/mcp-auth-completion.test.js` (after removing `todo`) passes
- [x] 1.2 Fix `mcpStatusImpl` in `src/tools/mcp/index.js` to derive flow state from the corrected token store read so a freshly authorized server reports `authenticated` rather than `expired`, and verify the corresponding status tests pass

## 2. Remove madz-invented expiry and refresh logic

- [x] 2.1 Delete `_isExpired` (`src/mcp/authProvider.js` 280-286) and verify no references remain in `src/`
- [x] 2.2 Delete `refreshTokens` (`src/mcp/authProvider.js` 300-359) and the `selectClientAuthMethod` import (line 7), and verify no references remain in `src/`
- [x] 2.3 Simplify `mcpAuthImpl` in `src/tools/mcp/index.js` by deleting the valid-token shortcut (358-361) and the refresh branch (363-369), and verify the auth tests pass
- [x] 2.4 Remove every use of `expires_at` and `issued_at` from `mcpTokensImpl` (200-212) and `mcpStatusImpl`, including the `expiresAt` output and the `expired` `flowState`; set `valid` to `Boolean(accessToken)`; keep `expires_in` as the SDK stored it, and verify the tokens/status tests pass
- [x] 2.5 Confirm the `tokenEndpoint` config key remains in `src/config/schemas/mcp.js` (do not remove it) and verify config validation still passes

## 3. Update tests and docs

- [x] 3.1 Delete or update the expiry/refresh tests in `tests/unit/mcp/authProvider.test.js` (the `refreshTokens` describe block) and verify the authProvider tests pass
- [x] 3.2 Delete or update the expiry/refresh tests and `_isExpired` stubs in `tests/unit/tools/mcp.test.js` and verify the mcp tests pass
- [x] 3.3 Remove `todo` from the `status` test in `tests/unit/tools/mcp-auth-completion.test.js` (keeping the characterization test for finding A) and verify it passes
- [x] 3.4 Update `openspec/specs/mcp-tool/spec.md` lines 72 and 143 and `docs/FEATURES.md` lines 235-237 to remove expiry/refresh descriptions, and verify the docs read correctly

## 4. Verification

- [x] 4.1 Run `npm run test` and verify all tests pass
- [x] 4.2 Run `npm run lint` and verify lint passes
- [x] 4.3 Run `npm run coverage` and verify coverage is maintained

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
