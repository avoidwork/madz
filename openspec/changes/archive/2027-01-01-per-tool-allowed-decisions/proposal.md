# Proposal

## Why

When a run pauses for human approval, the approval prompt is generic: approve or deny.
That flattens nuanced human intent to a boolean — a `file` edit could be approved,
approved-with-modification, or denied; a `process` spawn approved once, approved for this
session, or denied. madz already has the interrupt plumbing (a paused run resumes with the
user's answer), but nothing declares what answers are valid, and the resume path accepts
anything. This is an authorization gap: the resume path must fail closed.

## What Changes

- Add an optional `allowedDecisions: string[]` field to tool definitions and to the
  interrupt payload (e.g. `["approve", "approve-with-modification", "deny"]`).
- `surfaceInterrupt()` forwards `allowedDecisions` on the emitted `clarify` event so the
  resuming client renders exactly those options.
- New pure validation module (`src/stream/decisions.js`): validates an incoming decision
  against the declared set and refuses anything outside it with a clear domain error —
  non-string decisions, undeclared decisions, and resumes after interrupt expiry are all
  refused. The allowed set comes from the tool definition, never the client's request.
- Interrupt construction refuses an empty `allowedDecisions` list (an interrupt with no
  valid answers is a bug).
- `resumeProvider()` validates the decision against the recorded allowed set before
  issuing `Command({ resume })`.
- Tools that declare no `allowedDecisions` keep the current approve/deny behaviour —
  fully backwards compatible.

## Capabilities

### New Capabilities

- `hitl-allowed-decisions`: Per-tool declaration of the decisions a human-in-the-loop
  interrupt permits, and strict fail-closed validation of the resumed decision against
  that declared set.

### Modified Capabilities

<!-- None. clarify-tool, streaming-interruption, and interrupt-cleanup requirements are
     unchanged: tools without a declaration behave exactly as before. -->

## Impact

- **Code**: `src/stream/decisions.js` (new), `src/stream/interrupt.js` (forward the
  declared set; refuse empty lists at construction), `index.js` (`resumeProvider`
  validates before resuming).
- **Tests**: `tests/unit/stream/decisions.test.js` (new),
  `tests/unit/stream/interrupt.test.js` (extended).
- **Dependencies**: none — no new packages.
- **Security**: authorization surface; validation is strict and fail closed. An
  unrecognised decision never defaults to approve.

## Non-goals

- No global decision vocabulary (the meaningful decisions differ per tool).
- No client-side inference of decisions from tool names — the interrupt must state the
  valid set explicitly.
- No TUI rendering changes beyond what the event payload carries.
- No changes to existing tools' behaviour (they declare nothing and keep approve/deny).