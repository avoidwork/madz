# Proposal

## Why

The TUI renders a hardcoded set of state (conversation, todo, status bar). Agents carry more state — subagent snapshots, token accounting, custom middleware channels. Every new state channel requires a new panel component and a PR. That does not scale.

## What Changes

- Add `tui.projections` config section declaring state channels to render
- Define a projection registry with built-in renderers (list, meter, json, text)
- Register projections at TUI construction; unknown channel/renderer produces a warning, not a crash
- Projections are read-only — rendering state never mutates it

## Capabilities

### New Capabilities
- `tui-projections`: Config-driven state channel rendering in the TUI

### Modified Capabilities

(none)

## Impact

- `src/config/schemas/tui.js` — new `projections` array
- `src/tui/projections.js` — new projection registry module
- `tests/unit/tui/projections.test.js` — new test file
- No new packages

## Non-goals

- Replacing existing hardcoded panels (additive)
- Mutating state from projections
- Bypassing PII redaction