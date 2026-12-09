# Proposal

## Why

Under `RTE_LATE_INJECTION=true`, the `api` tool skips the entire credential block in `apiImpl` — including the operator-declared `hosts` policy check — so a credential host restriction is silently unenforced. A request pinned to a credential with `hosts: ["api.example.com"]` can be sent to any host permitted by `api.allowlist`, and if the RTE decorates that request on the wire, the real token reaches a host the operator never authorised (OWASP A01: Broken Access Control).

## What Changes

- Split the credential block in `apiImpl` (`src/tools/api/index.js`) into two concerns:
  - **Policy (both modes):** unknown-credential rejection and `hosts` pinning enforcement run regardless of `rteLateInjection`.
  - **Resolution (flag-off only):** `resolveCredential` and auth header attachment stay inside the `!isRteLateInjection()` bypass.
- Extract a small host-policy helper so the unknown-credential error string is not duplicated (DRY).
- Add three unit tests in `tests/unit/api.test.js` covering host pinning and unknown credentials under the flag.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `api-tool`: the requirement "api tool bypasses credential resolution under late injection" is clarified — the bypass covers credential *resolution* and header attachment only; host pinning and unknown-credential rejection are policy and apply in both modes.

## Impact

- `src/tools/api/index.js` — `apiImpl` credential block; new host-policy helper.
- `tests/unit/api.test.js` — three new tests in the existing "api tool RTE late injection credential bypass" describe block.
- No schema, config, or API surface changes. Flag-off behavior is unchanged.

## Non-goals

- Changing `resolveCredential` semantics or the allowlist behavior.
- Verifying or altering RTE platform-side decoration behavior (platform-side question; the unenforced policy is the bug regardless).
- Any UI, TUI, or documentation changes beyond the spec delta.