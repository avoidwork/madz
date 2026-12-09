# Design

## Context

See proposal.md — Why. The credential block in `apiImpl` (`src/tools/api/index.js`, ~lines 748-762) wraps everything — unknown-credential rejection, host pinning, resolution, header attachment — inside `if (!isRteLateInjection())`. `resolveCredential` (same file, ~165-188) already returns the "Unknown credential" error and the profile's `hosts` list; `hostMatchesPattern` comes from `src/sandbox/urlFilter.js`.

## Goals / Non-Goals

**Goals:**
- Host pinning and unknown-credential rejection enforced in both RTE modes.
- Flag-off behavior byte-identical to today.
- No duplicated error strings (AGENTS.md §1.4 DRY).

**Non-Goals:**
- Changing `resolveCredential`'s contract, allowlist behavior, or the policy schema.
- Any platform-side RTE decoration verification.

## Decisions

1. **Extract a `resolveHostPolicy(name, policy)` helper** returning `{ hosts }` or `{ error }` (unknown-credential error, same string as `resolveCredential`). Rationale: the issue offers two options — a helper, or calling `resolveCredential` and using only its `hosts` field. Calling `resolveCredential` under late injection would read secret env vars into memory even though the values are discarded, which contradicts the mode's contract ("the harness must not enforce credential resolution"). The helper keeps resolution untouched and the error string single-sourced by having `resolveCredential` delegate to it. Alternative rejected: duplicating the unknown-credential error inline (DRY violation).
2. **Run the host check before the late-injection branch**, after the helper lookup. Rationale: policy must gate the request in both modes; ordering keeps flag-off semantics identical (same errors, same order).
3. **`new URL(url).hostname` is safe** — input already passed `ApiInputSchema` validation upstream.

## Risks / Trade-offs

- [Helper adds a function] → Small, single-purpose, covered by the existing unknown-credential tests plus the new late-injection tests.
- [Flag-on requests to non-pinned hosts now rejected where they previously passed] → This is the intended fix; the allowlist still governs which hosts are reachable at all.