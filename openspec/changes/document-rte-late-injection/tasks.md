# Tasks

## 1. Document the flag in docs/CONFIGURATION.md

- [ ] 1.1 Add a top-level `rteLateInjection` row (default `false`, env var `RTE_LATE_INJECTION`) to the Config Reference table; verify the row renders in the table and mentions the env var
- [ ] 1.2 Add an "RTE Late Injection" section after "Environment Variable Alias Map" covering what the mode disables (provider credential enforcement, `api` credential resolution, Copilot device flow, schema-level credential checks), what it does not disable (allowlist, rate limiting, redirect validation, sandbox filtering), the honest security boundary including the currently-unenforced credential `hosts` pinning (reference #2316), and that the RTE must decorate auth on the wire or requests fail; verify each claim matches `openspec/specs/rte-late-injection/spec.md` and the implementation
- [ ] 1.3 Add a worked sandbox example combining `RTE_LATE_INJECTION=true` with a `MADZ_ENV_ALIAS_MAP` (base64-encoded JSON) for whatever the RTE injects; verify the example follows the existing alias-map example style and is syntactically valid shell

## 2. Cross-reference from docs/FEATURES.md

- [ ] 2.1 Add a cross-reference sentence in §Sandbox RTE linking to the new "RTE Late Injection" section in CONFIGURATION.md; verify the anchor slug matches the heading and the link resolves

## 3. Verification

- [ ] 3.1 Run `grep -rn "rteLateInjection" docs/` and confirm hits in both CONFIGURATION.md and FEATURES.md; run `npm run test` and `npm run lint` and confirm both pass

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
