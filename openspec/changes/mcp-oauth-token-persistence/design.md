# Design

## Context

See proposal.md - Why. The `LangChainOAuthClientProvider` class in `src/tools/mcp/authProvider.js` keeps tokens only in an in-memory field (`this._tokens`). `saveTokens()` (line 163) merely assigns `this._tokens = tokens` with no disk write. `tokens()` (line 155) reads from memory only. The constructor (line 66) initializes `this._tokens = undefined` and performs no load-on-startup. Additionally, `redirectToAuthorization()` (lines 286, 293) assigns `this._tokens` directly, bypassing `saveTokens()`.

## Goals / Non-Goals

- **Goals:** Add disk persistence for OAuth tokens, load them on startup, persist on every token write (including both authorization flows), and support refresh-token rotation.
- **Non-Goals:** No changes to the `@langchain/auth` SDK. No changes to the OAuth flow itself beyond persistence. No UI or configuration-surface changes.

## Decisions

### Token store location

The token store lives at `memory/mcp_auth.json`. The `memory/` directory is already gitignored (`.gitignore` line 2), so credentials are never committed. The store path is configurable via a `tokenStorePath` option (defaulting to `memory/mcp_auth.json`) so tests can point at a temp path and avoid polluting the real `memory/` directory.

### Load-on-startup via `_loadTokens()`

A private `_loadTokens()` method reads the token file and hydrates `this._tokens`. It is called from the constructor. Missing or corrupt files are handled gracefully: the method catches read/parse errors and leaves `this._tokens` as `undefined`, so startup never throws.

### Persist on save via `saveTokens()`

`saveTokens(tokens)` sets `this._tokens` and writes the tokens to disk. The file is written with mode `0o600` so credentials are not world-readable. The direct `this._tokens = {...}` assignments in `redirectToAuthorization()` are routed through `saveTokens()` so both the browser and non-interactive flows persist.

### Refresh-token rotation

A refresh path uses the persisted `refresh_token` to obtain a new access token when the current one expires (detected via `expires_at`/`expires_in` if present). The rotated tokens are persisted back to disk. If no `refresh_token` is present, the provider does not attempt a refresh and reports that authorization is required.

### Alternatives considered

- **Persist only in the browser flow:** Rejected — the non-interactive flow also acquires tokens and should persist them.
- **Use the `@langchain/auth` SDK's own persistence:** Rejected — the SDK does not provide a disk store for the provider-level tokens; persistence must live at the provider level so both flows are covered.

## Risks / Trade-offs

- [Disk write failure] → `saveTokens()` catches write errors and logs them without crashing the auth flow; the in-memory token is still set.
- [Token file permissions] → Written with mode `0o600`; the `memory/` directory is gitignored so tokens are never committed.
- [Corrupt token file] → `_loadTokens()` catches parse errors and leaves tokens `undefined`, so startup never throws.

## Migration Plan

No migration required. The token store is created on first successful authorization. Existing users simply re-authorize once, after which tokens persist.

## Open Questions

None.
