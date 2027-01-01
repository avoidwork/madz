# Proposal

## Why

The `subAgentsAsync` config section accepts entries whose `url` may use a forbidden scheme (`file://`, `gopher://`) or point to a host outside the configured outbound allowlist. Zod validates shape but cannot enforce these policy constraints. A bad URL currently reaches dispatch time, where it fails as a runtime error mid-run — the operator learns about it only after the orchestrator has started work.

## What Changes

- Add a new module `src/agent/validateSubAgentsAsync.js` that validates each `subAgentsAsync` entry at startup before agent construction.
- Validate `graphId` (defensive re-check), `url` (scheme + allowlist via `filterUrl()` from `src/sandbox/urlFilter.js`), `mode` (enum check), and `headers` (credential-shaped value detection).
- Invalid entries are logged at `warn` level with entry name and reason, then skipped. The orchestrator boots without them.
- Integrate the validation call in `createDeepAgentsOrchestrator()` before `createAsyncSubagentDefinitions()`.
- Add unit tests covering rejection of forbidden schemes, allowlist misses, invalid modes, and the log-and-skip behavior.

## Non-goals

- Changing the Zod schema (`src/config/schemas/subAgentsAsync.js`).
- Runtime dispatch-time validation changes.
- Modifying the deepagents library behavior.
- Rejecting entries that have syntactically valid but unresolvable URLs (those fail at dispatch, which is acceptable).

## Capabilities

### New Capabilities
- `subagentsasync-validation`: Startup validation of async subagent config entries — URL allowlist enforcement, scheme checks, mode validation, and credential-shaped header detection with log-and-skip semantics.

### Modified Capabilities
- `async-subagents`: The "Async subagent definitions" requirement is refined — definitions are now built from pre-validated entries only. Invalid entries are excluded before definitions are constructed.

## Impact

- **New file:** `src/agent/validateSubAgentsAsync.js`
- **Modified file:** `src/agent/deepAgents.js` (one import + one call site change)
- **New test file:** `tests/unit/validateSubAgentsAsync.test.js`
- **Dependencies:** Reuses `filterUrl()` from `src/sandbox/urlFilter.js` — no new packages.
- **Config:** Reads `config.api.allowlist` (existing outbound URL policy).