# Design

## Context

See proposal.md - Why. The root cause is in `src/mcp/authProvider.js`: `saveClientInformation()` (line ~181) only assigns `this._clientInformation` in memory and never writes to disk, while `saveTokens()` persists via `_persistTokens()` (line ~227). `_loadTokens()` (line ~201) restores `this._tokens` from the store entry keyed by `this._serverName` (line ~210) but never restores `this._clientInformation`.

## Goals / Non-Goals

**Goals:**
- Persist registered client information to `memory/mcp_auth.json` keyed by server name, alongside tokens.
- Load client information back on a fresh provider instance so `clientInformation()` returns the registered client_id.
- Add a regression test simulating a restart.

**Non-Goals:**
- No changes to the `mcp` tool orchestration in `src/tools/mcp/index.js`.
- No changes to token storage semantics beyond adding client info to the same keyed store structure.

## Decisions

**Decision: Store shape is `{ "<serverName>": { "tokens": {...}, "clientInformation": {...} } }`.**
The token store is a JSON object keyed by server name. Each server entry holds a `tokens` object (the OAuth token payload with `access_token`, etc.) and a `clientInformation` object (the DCR registration payload). This keeps both scoped per server name and lets them be written and read together through a single persistence path.

**Decision: Extend `_persistTokens()` to write the whole keyed store.**
Rather than adding a separate write path, `_persistTokens()` writes a store object containing both `tokens` and `clientInformation` keyed by server name. This keeps a single persistence path and ensures the two are written together. `saveTokens()` and `saveClientInformation()` both call `_persistTokens()` after updating their in-memory fields.

**Decision: Extend `_loadTokens()` to restore both tokens and client info.**
`_loadTokens()` reads the store entry for `this._serverName` and restores both `this._tokens` (from `entry.tokens`) and `this._clientInformation` (from `entry.clientInformation`). When no server name is set or no matching entry exists, both are assigned null/undefined as before.

**Decision: Backward compatibility with existing store entries.**
Existing store files may contain a per-server entry that is the token object directly (old shape) rather than `{ tokens, clientInformation }`. `_loadTokens()` detects this: if the entry has a `tokens` field, it reads `entry.tokens`; otherwise it treats the whole entry as the token object. This preserves previously persisted tokens.

**Alternative considered:** A separate `_persistClientInformation()` method. Rejected — it would duplicate the write path and risk the two being written inconsistently.

## Risks / Trade-offs

- [Changing the store file shape] → `_loadTokens()` handles both the new `{ tokens, clientInformation }` shape and the legacy direct-token shape, so existing token data is not lost.
- [Client info leaking to logs] → Client info is only written to the store file, never logged; the store directory is gitignored.
- [Breaking existing token load] → `_loadTokens()` keeps restoring `this._tokens`; client info is an additive restore.

## Migration Plan

No migration needed. The store file is additive; existing token entries remain valid via the backward-compatibility read path.

## Open Questions

None.
