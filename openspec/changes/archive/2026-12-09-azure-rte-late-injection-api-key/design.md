# Design: azure-rte-late-injection-api-key

## Context

See proposal.md — Why. The RTE late-injection credential relaxation is implemented for exactly one provider today: the OpenAI placeholder path in `src/provider/openai.js` (guarded by `isRteLateInjection()` from `src/config/config.js`). The Azure factory in `src/provider/azure.js` throws unconditionally on a missing `AZURE_OPENAI_API_KEY`, and `createChatModel` dispatches Azure before any flag check, so the RTE never sees the request.

## Goals / Non-Goals

**Goals:**
- Honor the `rte-late-injection` spec requirement ("the system SHALL NOT require a provider credential for authorization") for the Azure provider.
- Keep the change surgical: only the API-key check changes.

**Non-Goals:**
- No change to `createChatModel` dispatch order.
- No change to endpoint or deployment-name validation (the RTE cannot supply them).
- No change to Bedrock (safe by accident via the AWS SDK credential chain — out of scope for this issue).

## Decisions

1. **Placeholder sentinel `"rte-late-injection"`** — identical to the OpenAI path, so the SDK's credential check passes and the request goes out bare. Alternative considered: a distinct Azure-specific sentinel — rejected for consistency; the sentinel is never sent as a real credential and one shared value keeps grep-ability uniform.
2. **Import `isRteLateInjection` from `../config/config.js`** — matches `src/provider/openai.js:10` exactly. Alternative: reading `process.env.RTE_LATE_INJECTION` directly — rejected because the resolved config (env + `config.yaml`) is the single source of truth.
3. **Endpoint/deployment throws stay** — these are configuration, not credentials; failing fast in both modes preserves diagnosability.

## Risks / Trade-offs

- [Placeholder could be mistaken for a real credential] → It is a non-secret sentinel, never logged, never persisted; identical to the existing OpenAI pattern.
- [Relaxation could mask a genuine misconfiguration] → Only active when the operator explicitly opts in via `RTE_LATE_INJECTION`; the flag-unset path is unchanged.

## Migration Plan

None — behavior change is opt-in via the existing flag. Rollback is a revert of a single commit.