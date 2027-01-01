# Design

## Context

The `subAgentsAsync` config section is validated by Zod for shape (`graphId` non-empty string, `mode` enum, `headers` record). The `createAsyncSubagentDefinitions()` function in `src/agent/deepAgents.js` reads the config and builds definitions. The outbound URL allowlist is configured at `config.api.allowlist` and enforced by `filterUrl()` in `src/sandbox/urlFilter.js`. Currently, no validation occurs between config loading and definition construction — a bad URL reaches dispatch time.

## Goals / Non-Goals

**Goals:**
- Catch invalid `subAgentsAsync` entries at startup before the agent is constructed
- Reuse the existing `filterUrl()` allowlist enforcement — no duplicate logic
- Log-and-skip: invalid entries are reported but do not prevent boot
- Keep the validation logic isolated and testable

**Non-Goals:**
- Changing the Zod schema or config loading
- Modifying `createAsyncSubagentDefinitions()` internals
- Runtime dispatch-time validation
- Network connectivity checks (unresolvable URLs are allowed at startup)

## Decisions

### 1. Separate module: `src/agent/validateSubAgentsAsync.js`

**Decision:** Place validation in its own module rather than inline in `deepAgents.js`.

**Rationale:** `deepAgents.js` is already 770+ lines. A separate module keeps the validation logic unit-testable in isolation and follows the project's pattern of extracting focused concerns (e.g., `compaction.js`, `effectiveMessages.js`).

**Alternative considered:** Inline in `createAsyncSubagentDefinitions()`. Rejected because it would couple validation to definition construction and make testing harder.

### 2. Return a filtered config object

**Decision:** `validateSubAgentsAsync(config)` returns a new config object with `subAgentsAsync` replaced by only valid entries.

**Rationale:** This keeps `createAsyncSubagentDefinitions()` unchanged — it receives pre-filtered input. The caller in `createDeepAgentsOrchestrator()` simply passes the validated config instead of the raw one.

### 3. Use `config.api.allowlist` as the URL allowlist source

**Decision:** Read the allowlist from `config.api.allowlist`.

**Rationale:** This is the project's established outbound URL policy, used by the `api`, `web/browse`, `graphql`, and `decision` tools. Async subagents make outbound HTTP requests, so they should respect the same policy.

### 4. Credential detection is warn-only

**Decision:** Detect credential-shaped header values but do not reject the entry.

**Rationale:** Headers legitimately carry `Authorization: Bearer <token>` for authenticated subagent endpoints. Rejecting them would break valid configurations. The warning serves as an audit signal, not a gate.

### 5. URL query string redaction

**Decision:** Strip query parameters from URLs in log messages.

**Rationale:** URLs may embed secrets in query strings (e.g., `?api_key=...`). The log must name the rejected entry but must not echo secrets.

## Risks / Trade-offs

- **False negatives in credential detection:** A header value that doesn't match the patterns but is still a secret won't be flagged. Mitigation: the patterns cover the most common shapes; this is a best-effort audit signal.
- **Allowlist coupling:** If `config.api.allowlist` is empty, all public hosts are allowed. This matches the existing behavior of the `api` tool and is intentional.
- **No network check:** A syntactically valid URL to an unresolvable host passes validation. This is acceptable — the error surfaces at dispatch time with a clear message, and startup should not block on DNS.