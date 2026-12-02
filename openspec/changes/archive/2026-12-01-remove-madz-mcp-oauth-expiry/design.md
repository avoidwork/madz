# Design

## Context

See proposal.md - Why. The MCP OAuth code in madz carries madz-invented expiry logic that the `@modelcontextprotocol/client` SDK does not use, and `status`/`tokens` read the token store in a different shape than the provider writes it. The SDK is the source of truth for the OAuth lifecycle.

## Goals / Non-Goals

**Goals:**
- Make `status`/`tokens` read the token store in the shape the provider writes (`store[server].tokens`).
- Remove madz-invented expiry and refresh logic (`_isExpired`, `refreshTokens`, `expires_at`, `issued_at`).
- Leave the SDK to handle the OAuth lifecycle.

**Non-Goals:**
- No new dependencies.
- Does not touch the MCP browser OAuth completion work in #2232.
- Does not remove the `tokenEndpoint` config key.

## Decisions

**Decision 1: Read the token store via `store[server].tokens`.** `LangChainOAuthClientProvider._persistTokens` (`src/mcp/authProvider.js` 243-260) writes `{ [server]: { tokens, clientInformation } }`. `mcpTokensImpl` (`src/tools/mcp/index.js` 163-223) currently reads `entry.access_token` directly from `store[server]`. Fix the read to use `store[server].tokens.access_token` (and related fields). Alternative considered: changing the provider's write shape — rejected because the provider is the SDK-facing boundary and its shape is correct.

**Decision 2: Delete `_isExpired` and `refreshTokens`.** These duplicate the SDK's `authInternal` refresh (line 795 of `node_modules/@modelcontextprotocol/client/dist/public-CvV4ZHkX.mjs`). The SDK refreshes on 401 via `handleOAuthUnauthorized`. Removing them leaves the SDK to handle the lifecycle. `selectClientAuthMethod` import (line 7) exists only for `refreshTokens` and is removed with it.

**Decision 3: Simplify `mcpAuthImpl`.** Delete the valid-token shortcut (358-361) and the refresh branch (363-369). `auth` only runs the SDK `auth()` flow.

**Decision 4: Remove non-SDK fields.** Remove every use of `expires_at` and `issued_at` from `mcpTokensImpl` (200-212) and `mcpStatusImpl`, including the `expiresAt` output and the `expired` `flowState`. `expires_in` is the only SDK expiry field and is reported as the SDK stored it. `valid` in `mcpTokensImpl` becomes `Boolean(accessToken)`.

**Decision 5: Keep the `tokenEndpoint` config key.** `src/config/schemas/mcp.js` line 27 defines it and the schema is `.strict()` (line 36), so removing the key would reject existing configs that set it. It is read only by `refreshTokens`, which is being deleted, but the key must remain for config compatibility.

## Risks / Trade-offs

- [madz no longer proactively refreshes tokens] → The SDK handles refresh on 401 via `handleOAuthUnauthorized`/`authInternal`. This is the intended behavior per the issue.
- [Removing `expires_at`/`issued_at` may break tests that assert them] → Update the expiry/refresh tests listed in finding C, including `_isExpired` stubs in `tests/unit/tools/mcp.test.js`.
- [The `status` test in `mcp-auth-completion.test.js` is `it.todo`] → Remove `todo` so it passes after the token store read fix.

## Migration Plan

No data migration. The token store shape is unchanged (the provider already writes `store[server].tokens`); only the read side is fixed. Rollback is a revert of the change.

## Open Questions

None.
