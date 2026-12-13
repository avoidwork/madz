# Proposal

## Why

`validateEndpoint()` is defined identically three times inside `src/tools/poppy/` — browser.js, conversation.js, and tasks.js. The same presence-check plus `validateUrl()` wrapper is pasted into three modules of the same tool family, violating the project's DRY rule. `src/tools/poppy/common.js` already exists as the shared home for poppy helpers.

## What Changes

- Add an exported `validateEndpoint(endpoint)` async function to `src/tools/poppy/common.js`.
- Remove the three duplicated local definitions from browser.js, conversation.js, and tasks.js.
- Update the three modules to import `validateEndpoint` from `./common.js`.
- Retain the `validateUrl` import in tasks.js, which still uses it directly for `entry.url` validation.
- Add unit tests for the shared helper in `tests/unit/tools/poppy/common.test.js`.

## Capabilities

This is a pure refactor with no behavior change. No spec-level requirements change, so `skip_specs: true` is set in `.openspec.yaml`.

## Impact

- `src/tools/poppy/common.js` — new exported `validateEndpoint`.
- `src/tools/poppy/browser.js`, `conversation.js`, `tasks.js` — import the shared helper, remove local copies.
- `tests/unit/tools/poppy/common.test.js` — new test file.
- No API, dependency, or external behavior changes. The SSRF-relevant `validateUrl` delegation is preserved exactly.

## Non-goals

- No change to `validateUrl` semantics or the SSRF guard.
- No change to any other poppy module or tool.
