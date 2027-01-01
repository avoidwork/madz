# Design

## Context

See proposal.md — Why. Current state: the `clarify` tool (`src/tools/clarify/`)
pauses the agent via LangGraph `interrupt()`; `src/stream/interrupt.js`
(`surfaceInterrupt`) assumes every `__interrupt__` payload is a clarify question
and emits a `clarify` event; `resumeProvider` in `index.js` resumes with
`new Command({ resume: answer })` where `answer` is a plain string; the TUI arms
`pendingClarifyRef` in `src/tui/conversationArea.js` and routes the next input to
the resume path. langchain's installed version ships
`humanInTheLoopMiddleware` and `isToolApprovalInterrupt` in
`langchain/dist/agents/middleware/hitl` — the middleware accepts
`interruptOn: Record<string, boolean | InterruptOnConfig>` where
`InterruptOnConfig = { allowedDecisions, description?, argsSchema?, when? }`, and
raises interrupts whose value carries `actionRequests`/`reviewConfigs`.

## Goals / Non-Goals

**Goals:**

- Translate `agent.interruptOn` config into a langchain HITL middleware instance.
- Keep the default (unconfigured) path byte-for-byte unchanged.
- Classify and surface tool-approval interrupts distinctly from clarify interrupts.
- Resume with validated decisions; refuse disallowed decision types locally.

**Non-Goals:**

- Per-subagent HITL (deepagents does not propagate orchestrator middleware).
- Rich interactive TUI decision picker (text commands only).
- Runtime hot-reload of the config section.

## Decisions

1. **Use langchain's `humanInTheLoopMiddleware` rather than a custom middleware.**
   The library implements interrupt/resume, edit validation, batched action
   requests, and per-call gating. madz adds only config translation and UI
   surfacing. Alternative — custom middleware wrapping `interrupt()`: rejected,
   it would duplicate battle-tested logic and drift across langchain upgrades.

2. **New builder module `src/agent/hitlMiddleware.js` exporting
   `buildHitlMiddleware(config, toolNames)`.** Returns `null` when
   `config.agent.interruptOn` is empty; otherwise validates each tool name against
   the registered orchestrator tool names (fail-soft: `logger.warn` + skip,
   matching the `compiledGraphs` precedent), maps each entry's
   `rejectionMessage` into the middleware config (langchain's reject decision
   carries an optional `message`; the builder wraps the interruptOn entry so a
   reject without a user message falls back to the configured text), and returns
   the middleware instance. Alternative — inline the builder in `deepAgents.js`:
   rejected, it would bloat an already 1000+ line module and complicate unit
   testing.

3. **Middleware position: early in the stack, before summarization and
   token-budget middlewares.** AgentNode composes the `wrapToolCall` chain so
   earlier entries gate tool execution first; the innermost middlewares
   (token-budget, context-calibration) must observe the final request. The HITL
   middleware is appended after the filesystem/interpreter/skills middlewares but
   before `summarizationMiddleware`.

4. **Structural interrupt classification in `surfaceInterrupt`.** Detect
   tool-approval payloads by the presence of an `actionRequests` array on the
   interrupt value (langchain's `HITLRequest` shape) and emit
   `{ type: "toolApproval", actionRequests, reviewConfigs, interruptId }`;
   clarify payloads (carrying `question`) keep the existing `clarify` event.
   Alternative — importing `isToolApprovalInterrupt` from langchain: used as a
   secondary check when importable, but the structural check is the primary
   signal so a langchain export rename cannot silently misclassify.

5. **Resume payload: structured decisions alongside plain strings.**
   `resumeProvider` keeps its signature; when the TUI has a pending tool approval
   it builds `{ decisions: [{ type, editedAction?, message? }, ...] }` (one
   decision per action request, in order) and passes it as the resume value.
   Plain-string resumes hit the clarify path unchanged. Before resume, the TUI
   validates each decision `type` against the matching
   `reviewConfigs[].allowedDecisions` and refuses mismatches locally (defense in
   depth; the library validates again on resume).

6. **TUI text commands for decisions.** With a pending approval armed, the next
   input is parsed as: `approve`, `reject [message]`, `respond <text>`,
   `edit <json>` (JSON object of edited args). Pending-approval state is cleared
   on resume, on ESC interrupt, and on new session — mirroring
   `pendingClarifyRef` lifecycle.

## Risks / Trade-offs

- [Payload shape drift across langchain versions] → Structural detection keyed on
  `actionRequests`/`reviewConfigs` fields; unit tests pin the shapes; a rename
  fails loudly in tests rather than silently misclassifying.
- [Middleware ordering interacts with deepagents internals] → Registered before
  summarization/token-budget; verified by orchestrator-build unit test and the
  app-start check.
- [Text-command parsing ambiguity (`respond` text starting with a decision
  keyword)] → First whitespace-delimited token selects the decision; the rest is
  verbatim payload. Documented in the TUI prompt.
- [Subagent tool calls bypass HITL] → Documented limitation; orchestrator-level
  gating only. Subagents inherit sandbox permissions, which remain the guard.
- [Crafted resume payloads] → Local validation against `allowedDecisions` plus
  the library's own resume validation; disallowed types never reach the graph.

## Migration Plan

Additive and opt-in: no migration needed. Rollback = revert the branch; with no
`agent.interruptOn` configured the code path is inert.