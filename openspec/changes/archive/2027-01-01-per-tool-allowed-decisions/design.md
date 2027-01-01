# Design

## Context

See proposal.md — Why. The existing plumbing: tools pause via LangGraph's `interrupt()`;
`surfaceInterrupt()` (`src/stream/interrupt.js`) detects the `__interrupt__` chunk in the
`values` stream and emits a `clarify` event (`question`, `choices`, `interruptId`) to the
streaming callback; `resumeProvider()` (`index.js`) issues `new Command({ resume: answer })`
on the same thread. Nothing constrains what `answer` may be. See the specs for the
required behavior.

## Goals / Non-Goals

**Goals:**
- A pure, unit-testable validation module for decision sets.
- `allowedDecisions` carried end-to-end: tool definition → interrupt payload → surfaced
  event → resume validation.
- Fail-closed resume validation with clear domain errors.
- Zero behaviour change for tools that declare nothing.

**Non-Goals:**
- TUI rendering of the decision options (the event payload is the contract; rendering is
  a separate concern).
- Changing any existing tool to declare decisions in this change.
- A global decision vocabulary or client-side inference (rejected in the proposal).

## Decisions

1. **New pure module `src/stream/decisions.js`.** Holds `DecisionError` (domain error
   extending `Error`, per AGENTS.md §3.3), `normalizeAllowedDecisions(list)` (validates
   the declaration at construction: must be a non-empty array of non-empty unique
   strings; throws `DecisionError` otherwise), and `validateDecision(decision,
   allowedDecisions)` (returns the decision when it is a string in the set; throws
   `DecisionError` otherwise, with the permitted set in the message).
   *Alternative considered:* inline validation in `interrupt.js` — rejected: mixes
   authorization logic into stream detection and is harder to test in isolation.

2. **`surfaceInterrupt()` forwards, never infers.** When the interrupt value carries
   `allowedDecisions`, the emitted event includes them unchanged; when it does not, the
   event is byte-identical to today's. An empty declared list is refused at surfacing
   time via `normalizeAllowedDecisions` (fail at construction, per the spec).
   *Alternative considered:* validating only at resume — rejected: the spec requires
   refusing a decision-less interrupt at construction.

3. **Resume validation in `resumeProvider()` against a recorded set.** `surfaceInterrupt`
   records the declared set for the pending interrupt (keyed by interrupt id) in a small
   module-level registry in `decisions.js` (`recordPendingDecisions(interruptId, list)` /
   `takePendingDecisions(interruptId)`). `resumeProvider(answer, ...)` validates the
   answer against the recorded set before issuing `Command({ resume })`; when no set was
   recorded (legacy interrupt) it proceeds unchanged. `takePendingDecisions` consumes the
   entry, so a second resume for the same interrupt finds nothing and is refused when a
   set was expected — this is the expiry/consumption guard.
   *Alternative considered:* trusting the client to send the allowed set — rejected: a
   client could widen its own permissions. The set must come from the tool definition.

4. **Domain error, not silent fallback.** Every refusal raises `DecisionError` with a
   message naming the offending decision and the permitted set. The caller (TUI/boundary)
   surfaces it; nothing defaults to approve.

## Risks / Trade-offs

- [Module-level registry leaks across sessions] → Entries are consumed on resume
  (`take`), and only declared-set interrupts register; legacy interrupts register nothing.
- [Registry grows if an interrupt is never resumed] → Bounded by pending interrupts per
  process; a paused run holds at most one pending interrupt (clarify asks one question at
  a time). Acceptable; no TTL needed for a CLI process lifetime.
- [Breaking existing event consumers] → None: `allowedDecisions` is only added when the
  interrupt declares it; existing tests in `tests/unit/stream/interrupt.test.js` must
  keep passing unmodified.
- [Validation too strict for future tools] → The set is per-tool and optional; tools
  adopt it incrementally.

## Migration Plan

Purely additive. No config, no data migration. Rollback is a revert of the branch.