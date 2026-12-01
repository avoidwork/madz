## Context

The `mcp` tool is built in `buildToolConfig` (agent layer) with no access to the TUI. Copilot solves the equivalent problem with a module-level handler (`setAuthRequiredHandler` in `src/provider/copilotAuth.js`). See proposal.md - Why.

## Goals / Non-Goals

**Goals:** report the poll result to the TUI for success and failure, once per poll.
**Non-Goals:** changes to expiry, token-store reads, `status`/`tokens`, poll timing, adapters (issue #2233).

## Decisions

- New `src/mcp/authNotify.js` holds one registered handler (`setAuthCompleteHandler`) and `notifyAuthComplete(result)`, mirroring `setAuthRequiredHandler`. A throwing handler is logged, never propagated. Alternative: have app.js consume `authPoll.js` directly — rejected to keep poll internals out of the TUI.
- `startBackgroundPoll` calls `options.onAuthComplete`; `src/tools/index.js` supplies `notifyAuthComplete`. The callback runs for success, failure, and thrown poll errors.
- `startBackgroundPoll` returns early when a poll is already in flight (`getPollInFlight`), so repeated `auth` calls do not report one completion twice.
- `app.js` exports `handleMcpAuthComplete(conversationArea, result)` (pure, testable) and registers it in a mount effect whose cleanup unregisters the handler.

## Risks / Trade-offs

- [No TUI registered] → `notifyAuthComplete` is a no-op.
