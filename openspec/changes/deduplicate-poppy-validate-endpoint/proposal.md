# Proposal

## Why

`validateEndpoint()` is defined identically three times inside `src/tools/poppy/` — browser.js, conversation.js, and tasks.js. The same presence-check plus `validateUrl()` wrapper is pasted into three modules of the same tool family, violating the DRY rule.

## What Changes

- Add exported `validateEndpoint(endpoint)` to `src/tools/poppy/common.js`.
- Update `src/tools/poppy/browser.js`, `conversation.js`, and `tasks.js` to import it from common.js and remove their local copies.
- Preserve exact semantics: empty endpoint returns `{ok: false, error: "endpoint is required"}`; otherwise delegates to `validateUrl`.

## Capabilities

### New Capabilities

None. Pure refactor with no spec-level behavior change.

### Modified Capabilities

None. No requirement changes.

## Impact

- `src/tools/poppy/common.js` — new `validateEndpoint` export.
- `src/tools/poppy/browser.js`, `conversation.js`, `tasks.js` — import the shared helper.
- No API, dependency, or external behavior changes.

## Non-goals

- No change to the SSRF guard (HTTPS/non-private enforcement preserved).
- No change to `validateUrl` in discovery.js.
