# Tasks

## 1. Implementation

- [x] 1.1 Extract `resolveHostPolicy(name, policy)` helper in `src/tools/api/index.js` returning `{ hosts }` or the existing `{ error: "Unknown credential: ..." }`; have `resolveCredential` delegate to it so the error string is single-sourced. Verify: existing `resolveCredential` tests still pass.
- [x] 1.2 Split the credential block in `apiImpl`: run `resolveHostPolicy` + the `hosts` pinning check (via `hostMatchesPattern`) in both modes; keep `resolveCredential` + `auth` attachment inside `if (!isRteLateInjection())`. Verify: existing flag-off host-pinning test ("sends the credential only to permitted hosts") still passes.

## 2. Tests

- [x] 2.1 Add "enforces credential host pinning when the flag is set" to the "api tool RTE late injection credential bypass" describe block in `tests/unit/api.test.js`: flag on, mismatched host, assert `ok === false` and the error mentions the host. Verify: test passes.
- [x] 2.2 Add "allows a pinned host when the flag is set": flag on, matching host, assert `ok === true` and `calls[0].options.headers.Authorization === undefined`. Verify: test passes.
- [x] 2.3 Add "rejects an unknown credential when the flag is set": flag on, unknown credential name, assert `ok === false` with the "Unknown credential" error. Verify: test passes.

## 3. Verification

- [x] 3.1 Run `npm run test` — full suite passes. Run `npm run lint` — no lint or format errors.

## Workflow follow-up

- Archive this change via the openspec-archive-change skill after implementation and PR updates.