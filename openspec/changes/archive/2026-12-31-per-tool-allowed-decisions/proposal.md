# Proposal

## Why

The current clarify-based interrupt is binary: the user can answer or not. madz
cannot express nuanced approval workflows for different tool categories — e.g.
allowing approve/edit/reject on file writes while only allowing approve/reject on
shell execution. langchain ships `humanInTheLoopMiddleware` with per-tool
`allowedDecisions`; madz needs to wire it in so sensitive tools pause for human
review before executing (issue #2872).

## What Changes

- Add an `agent.interruptOn` config section (Zod schema) mapping tool names to a
  boolean or `{ allowedDecisions, description?, rejectionMessage? }` object.
  `allowedDecisions` is a non-empty subset of `approve | edit | reject | respond`.
  Defaults to `{}` — the feature is off by default.
- Add `src/agent/hitlMiddleware.js`: a builder that validates configured tool
  names against the registered orchestrator tool set (fail-soft: unknown names
  warn and are skipped), maps `rejectionMessage` into reject handling, and returns
  a `humanInTheLoopMiddleware` instance from `langchain` (or `null` when
  unconfigured).
- Register the middleware in the orchestrator stack in `src/agent/deepAgents.js`,
  before the innermost summarization/token-budget middlewares.
- Extend `src/stream/interrupt.js` to classify interrupts structurally: clarify
  payloads keep emitting the existing `clarify` event; tool-approval payloads
  (`actionRequests`/`reviewConfigs`) emit a new `toolApproval` event.
- Extend the resume path (`index.js` `resumeProvider`, TUI pending state in
  `src/tui/conversationArea.js`) to accept structured decision payloads
  (`approve` / `edit` / `reject [message]` / `respond <text>`), validating the
  chosen decision against the interrupt's `allowedDecisions` before resume.

## Capabilities

### New Capabilities

- `tool-approval-interrupts`: Per-tool human-in-the-loop approval — the
  `agent.interruptOn` configuration contract, middleware wiring, interrupt
  classification/surfacing, decision resume semantics, and rejection-message
  handling.

### Modified Capabilities

<!-- None: clarify interrupt behavior and streaming-interruption requirements are
     unchanged; tool-approval interrupts are additive and classified separately. -->

## Impact

- **Code:** `src/config/schemas/agent.js` (new schema), new
  `src/agent/hitlMiddleware.js`, `src/agent/deepAgents.js` (middleware
  registration), `src/stream/interrupt.js` (classification), `index.js`
  (resume payload), `src/tui/conversationArea.js` (pending-approval state and
  decision routing).
- **Dependencies:** none — uses langchain's built-in
  `humanInTheLoopMiddleware` (verified present in the installed version).
- **Behavior:** unchanged when `agent.interruptOn` is unconfigured (default).
- **Tests:** new unit tests for the schema, builder, interrupt classification,
  and resume validation; existing clarify/interrupt tests must pass unchanged.

## Non-goals

- Per-subagent interrupt configuration (deepagents does not propagate the
  orchestrator's middleware to subagents).
- A full interactive TUI decision picker (text commands ship; a richer picker is
  a follow-up).
- Runtime hot-reload of the `interruptOn` section.
- Changes to `src/shared/cancelledToolMessage.js` beyond verification.