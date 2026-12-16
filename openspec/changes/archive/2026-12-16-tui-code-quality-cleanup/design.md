# Design

## Context

See proposal.md - Why. The TUI module has accumulated copy-paste duplication across `src/tui/`, and two exported symbols lack doc comments. This is a pure refactor: no behavior change, no spec-level change (`skip_specs: true`).

## Goals / Non-Goals

**Goals:**
- Extract the duplicated onboarding exit/dismiss sequence in `src/tui/app.js` into shared helpers.
- Consolidate the duplicated `_setConfigValue` handler in `src/tui/commandParser.js`.
- Reduce the heaviest duplication in `src/tui/conversationArea.js` by extracting shared streaming helpers.
- Add JSDoc to `BANNER_ART` and `OnboardingPanel`.

**Non-Goals:**
- No change to TUI behavior, rendering, or command semantics.
- No new features or capabilities.
- No changes outside `src/tui/`.

## Decisions

**1. Two helpers in `app.js` rather than one.** The duplicated sequence appears in two behavioral contexts: an *exit* (which also calls `exitRef.current()`, terminating the app) and a *dismiss* (which does not). A single helper would either over- or under-call `exitRef.current()`. Decision: introduce `exitOnboarding()` (calls `exitRef.current()`) and `dismissOnboarding()` (does not). Alternatives considered: a single helper with a boolean flag — rejected as less readable and more error-prone at call sites.

**2. Private helper method in `commandParser.js`.** The `config` command handler duplicates the guarded `_setConfigValue` invocation and result construction. Decision: extract a private method `#setConfig(ctx, dotPath, valueStr)` that returns the result object when `_setConfigValue` is present, or `null` otherwise. Both branches call it and fall through to the usage message on `null`. Alternatives considered: a module-level function — rejected because the handler needs access to the class's dispatch context and the project convention uses `#` private methods.

**3. Shared helpers in `conversationArea.js`.** The streaming handler duplicates the reasoning-append guard and the streaming-segment update + `_triggerRender()` pattern. Decision: extract `appendReasoning(committedReasoningRef, text)` (the `endsWith`/`^[A-Z]` guard) and a `renderStreamingSegment(segments, extra)` helper that calls `updateMessage` + `_triggerRender()`. Only genuinely identical sub-blocks are extracted; the `message`/`reasoning`/`tool` branches differ in segment shape and context-update arguments, so those remain distinct. Alternatives considered: extracting entire event branches — rejected as too coarse and riskier for behavior preservation.

**4. Doc comments.** Add JSDoc to the exported `BANNER_ART` constant and the exported `OnboardingPanel` component, per the project convention that all public symbols carry JSDoc.

## Risks / Trade-offs

- [Streaming handler is behavior-critical] → Refactors are strictly behavior-preserving; only identical sub-blocks are extracted. Verified by `npm run test` and `npm run lint`.
- [Helper extraction could subtly change call semantics] → The `exitOnboarding`/`dismissOnboarding` distinction is preserved exactly; the `_setConfigValue` result shape and fall-through are preserved.
