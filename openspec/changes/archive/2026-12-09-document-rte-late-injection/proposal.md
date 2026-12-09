# Proposal

## Why

The `rteLateInjection` flag (env var `RTE_LATE_INJECTION`) shipped through the openspec workflow — spec, implementation, CHANGELOG — but the user-facing docs step was never performed. `grep -rn "rteLateInjection\|RTE_LATE_INJECTION" docs/` returns zero hits, so operators deploying madz into a sandbox where a runtime environment (RTE) decorates auth on the wire have no guide to read. They would have to find `openspec/specs/rte-late-injection/spec.md`, which is a spec, not a guide. Closes #2324.

## What Changes

- Add a top-level `rteLateInjection` row (default `false`, env var `RTE_LATE_INJECTION`) to the Config Reference table in `docs/CONFIGURATION.md`.
- Add an "RTE Late Injection" section to `docs/CONFIGURATION.md` explaining what the mode disables (provider credential enforcement, `api` credential resolution, Copilot device flow, schema-level credential checks), what it does **not** disable (allowlist, rate limiting, redirect validation, sandbox filtering), the honest security boundary including the currently-unenforced credential `hosts` pinning (tracked by #2316), and that the RTE must decorate auth on the wire or requests fail.
- Add a worked sandbox example combining `RTE_LATE_INJECTION=true` with a `MADZ_ENV_ALIAS_MAP` for whatever the RTE injects.
- Add a cross-reference from `docs/FEATURES.md` §Sandbox RTE to the new section.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. This is a documentation-only change; no spec-level behavior changes. The authoritative behavior spec `openspec/specs/rte-late-injection/spec.md` already exists and is unchanged.

## Impact

- `docs/CONFIGURATION.md` — new table row, new section, worked example.
- `docs/FEATURES.md` — one cross-reference sentence in §Sandbox RTE.
- No source code, no tests, no config schema changes.

## Non-goals

- No changes to `openspec/specs/rte-late-injection/spec.md` or any other spec.
- No fix for the host-pinning bypass (#2316) — the docs state the boundary honestly instead.
- No new tests; the issue's Testing Strategy is grep + link verification, and the behavior is already covered by existing unit tests.
