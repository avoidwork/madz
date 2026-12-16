# Proposal

## Why

An audit of `src/tui/` graded the module at C (67/100) with 33 low-severity code-quality issues: copy-paste code duplication across 14 files and two missing doc comments on exported symbols. No security or correctness defects were found. This cleanup reduces maintenance cost and the risk of divergent fixes without changing behavior.

## What Changes

- Refactor the duplicated `setShowBanner(true); setShowOnboarding(false);` sequence in `src/tui/app.js` into shared helpers, preserving the distinction between an exit (which also calls `exitRef.current()`) and a plain dismiss.
- Consolidate the duplicated `_setConfigValue` handler block in `src/tui/commandParser.js` into a single shared handler.
- Reduce the heaviest duplication in `src/tui/conversationArea.js` by extracting shared reasoning-append and streaming-segment helpers.
- Add JSDoc comments to the exported `BANNER_ART` in `src/tui/banner.js` and the exported `OnboardingPanel` in `src/tui/onboardingPanel.js`.

No behavior changes. No breaking changes.

## Capabilities

### New Capabilities

None. This is a pure refactor with no spec-level behavior change, so `skip_specs: true` is set in `.openspec.yaml`.

### Modified Capabilities

None.

## Impact

- `src/tui/app.js` — extract onboarding exit/dismiss helpers.
- `src/tui/commandParser.js` — consolidate the config-set handler.
- `src/tui/conversationArea.js` — extract shared streaming helpers.
- `src/tui/banner.js` — add doc comment to `BANNER_ART`.
- `src/tui/onboardingPanel.js` — add doc comment to `OnboardingPanel`.

## Non-goals

- No change to TUI behavior, rendering, or command semantics.
- No new features or capabilities.
- No changes outside `src/tui/`.
- No changes to tests (the existing suite must continue to pass unchanged).
