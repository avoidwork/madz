# Proposal

## Why

The MCP OAuth client provider (`src/tools/mcp/authProvider.js`, class `LangChainOAuthClientProvider`) does not persist auth tokens to disk. Tokens are held in memory only and are lost on every restart, forcing a re-run of the browser OAuth flow each time the harness starts. This defeats the purpose of OAuth refresh tokens and adds friction to every session.

## What Changes

- Add a persistent token store at `memory/mcp_auth.json` for the MCP OAuth client provider.
- Add a `_loadTokens()` method called from the constructor to hydrate `this._tokens` on startup, so previously acquired tokens are reused across restarts.
- Update `saveTokens()` to write tokens to disk (with restricted file permissions, mode `0o600`) after setting `this._tokens`.
- Route the direct `this._tokens = {...}` assignments in `redirectToAuthorization()` through `saveTokens()` so both the browser and non-interactive flows persist.
- Add a refresh path that uses the persisted `refresh_token` to obtain a new access token when the current one expires, and persists the rotated tokens.
- Handle a missing or corrupt token file gracefully (no crash; tokens remain `undefined`).
- Extend `tests/unit/tools/mcp/authProvider.test.js` to verify disk write on save, load-on-startup, redirect persistence, refresh rotation, and missing-file handling.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mcp-auth-provider`: The built-in OAuth client provider SHALL persist acquired tokens to disk and load them on startup, so tokens survive restarts and are reused (with refresh-token rotation) instead of requiring fresh authorization.

## Impact

- `src/tools/mcp/authProvider.js` — the `LangChainOAuthClientProvider` class; add `_loadTokens()`, update `saveTokens()`, route `redirectToAuthorization()` writes through `saveTokens()`, add refresh handling.
- `tests/unit/tools/mcp/authProvider.test.js` — extend with persistence tests.
- No changes to the `@langchain/auth` SDK or the OAuth flow itself beyond persistence.

## Non-goals

- No changes to the `@langchain/auth` SDK.
- No changes to the OAuth flow itself beyond persistence.
- No changes to other MCP auth providers.
- No UI or configuration-surface changes.
