# Proposal

## Why

The system prompt (`prompts/SYSTEM_PROMPT.md`) has no directive governing what happens when a user sends a new statement mid-turn (an interrupt). Several rules assume a single uninterrupted task and conflict when interrupted, producing inconsistent agent behavior — ghost/duplicate responses, lost state, and unpredictable task switching.

## What Changes

- Add a single precedence directive to `prompts/SYSTEM_PROMPT.md` defining interrupt handling.
- The directive states that a new user message mid-turn supersedes the in-progress task.
- The directive requires reconciling in-progress state (todo list, spawned processes) before responding.
- The directive resolves the conflict between rule 4.6 (stay on task), rule 3.8 (execute immediately on direction), and rule 2.12 (handle requests sequentially).
- No code changes — the interrupt machinery already exists and works.

## Capabilities

### New Capabilities

None — this is a pure documentation/prompt change with no spec-level behavior change. `skip_specs: true` is set in `.openspec.yaml`.

### Modified Capabilities

None.

## Impact

- `prompts/SYSTEM_PROMPT.md` — the only file modified.
- No code, API, or dependency changes.
- No behavior change to the interrupt machinery (`src/session/stateManager.js`, `src/tui/conversationArea.js`, `src/tui/app.js`).

## Non-goals

- No changes to the interrupt machinery itself.
- No changes to other prompt directives beyond the new interrupt rule.
- No changes to the clarify-pause flow (which already routes to `resumeProvider`).
