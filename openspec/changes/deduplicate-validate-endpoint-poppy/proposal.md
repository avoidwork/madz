# Proposal

## Why

`validateEndpoint()` is defined identically three times inside `src/tools/poppy/` — browser.js, conversation.js, and tasks.js. The same presence-check plus `validateUrl()` wrapper is pasted into three modules of the same tool family, violating the DRY rule. `src/tools/poppy/common.js` already exists as the shared home for poppy helpers.

## What Changes

- Add an exported `validateEndpoint(endpoint)` function to `src/tools/poppy/common.js`.
- Remove the local `validateEndpoint` definitions from `src/tools/poppy/browser.js`, `src/tools/poppy/conversation.js`, and `src/tools/poppy/tasks.js`.
- Update the three call sites to import `validateEndpoint` from `./common.js`.
- Remove any now-unused `validateUrl` imports to avoid dead code.
- Add unit tests for the shared helper in `tests/unit/tools/poppy/common.test.js`.

This is a pure refactor: no behavior change, no new capability, no spec-level requirement change.

## Capabilities

### New Capabilities

None. This change introduces no new system behavior.

### Modified Capabilities

None. No spec-level behavior changes — this is a pure refactor of existing code. `skip_specs: true` is set in `.openspec.yaml`.

## Non-goals

- No change to `validateUrl`, `fetchJson`, or any other poppy helper.
- No change to the SSRF-relevant HTTPS/non-private enforcement semantics.
- No change to the browser/conversation/tasks tool behavior.

## Impact

- `src/tools/poppy/common.js` — gains the exported `validateEndpoint` helper.
- `src/tools/poppy/browser.js`, `src/tools/poppy/conversation.js`, `src/tools/poppy/tasks.js` — import the shared helper, remove local definitions.
- `tests/unit/tools/poppy/common.test.js` — new test file.
- No new dependencies.
