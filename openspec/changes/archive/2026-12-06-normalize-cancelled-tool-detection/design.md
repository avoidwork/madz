# Design

## Context

See proposal.md — Why. `src/shared/cancelledToolMessage.js` exports two predicates over one regex. The two differ in exactly two respects: where the text lives (`content` on a ToolMessage, `text` / `data.text` on a stream event) and whether an absent status is tolerated. Issue 2280 already made the regex structural; this change is about entry points.

## Goals / Non-Goals

**Goals:**
- One exported predicate that both rendering paths call.
- Preserve the existing status distinction exactly — not unify it.
- No user-visible behavior change.

**Non-Goals:**
- Not touching the regex, the flag consumers, or how streaming events are produced.

## Decisions

**One predicate, not a wrapper.** A thin `isCancelledToolEvent` delegating to a shared core would keep two names alive. The point is one signal, so the second export is removed rather than aliased.

**The gate is preserved, not unified.** The message path always carries a status and requires `"error"`; the stream path may carry none and tolerates that. A predicate that always required `status === "error"` would stop matching status-less stream events and silently reopen the leak. The merged predicate reads the status the same way both callers already did: `data?.status ?? status`, absent-is-okay, non-`"error"`-is-rejected.

**Text resolution order.** `content` first, then `data?.text`, then `text`. A ToolMessage has `content`; a stream event has one of the text fields. The order matters only if an object somehow carries both, in which case the message shape wins — which is the shape with the stricter gate.

## Risks / Trade-offs

- Merging the predicates could accidentally loosen the gate → the spec adds a "Stream event without a status" scenario and the tests keep the `status: "success"` rejection case, so a loosened gate fails the suite.
- A real tool printing the structural form with `status: "error"` would be hidden → unchanged trade-off, already accepted in issue 2280.
- Renaming an exported symbol could miss a call site → grep for both old names across `src/` and `tests/` before committing.