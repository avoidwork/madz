# Design

## Context

See proposal.md — Why. The flag's behavior is authoritatively specified in `openspec/specs/rte-late-injection/spec.md` and implemented across `src/config/config.js` (`rteLateInjection`, `isRteLateInjection()`), `src/provider/openai.js` (placeholder instead of throw), `src/tools/api/index.js` (bare requests, no auth header), `index.js` + `src/tui/app.js` (Copilot device-flow short-circuit), and `src/config/schemas/api.js` (credential-profile validation gating). `docs/CONFIGURATION.md` already documents `MADZ_ENV_ALIAS_MAP` in its "Environment Variable Alias Map" section, which the worked example must build on.

## Goals / Non-Goals

**Goals:**

- Operators can discover the flag from `docs/CONFIGURATION.md` alone (table row + section + example).
- The security boundary is stated honestly: what is bypassed, what is not, and the currently-unenforced credential `hosts` pinning.
- `docs/FEATURES.md` §Sandbox RTE cross-references the new section.

**Non-Goals:**

- No spec changes, no source changes, no new tests.
- No fix for #2316 (host-pinning bypass).

## Decisions

### Decision 1: Section placement — after "Environment Variable Alias Map"

The new "RTE Late Injection" section goes at the end of `docs/CONFIGURATION.md`, immediately after the "Environment Variable Alias Map" section, because the worked example combines `RTE_LATE_INJECTION` with `MADZ_ENV_ALIAS_MAP` and readers benefit from having that section fresh. Alternative considered: placing it near the "API Tool" section — rejected because the mode spans providers, the api tool, and the Copilot flow, so it is not an api-tool concern.

### Decision 2: State the host-pinning gap as current behavior with a pointer to #2316

The issue's Security Considerations require the docs never claim a bypass that no longer exists. The `hosts` pinning check currently lives inside the credential-resolution bypass (`src/tools/api/index.js`), so under late injection it is unenforced. The docs will state this as current behavior and reference #2316, so when that fix lands the sentence is updated rather than having been wrong. Alternative considered: omitting the caveat — rejected because it would overstate the security boundary.

### Decision 3: Table row in the top-level section of the Config Reference table

`rteLateInjection` is a top-level config key (no section prefix), matching how `persistence`/`search` rows appear. The row notes the env var and default `false`.

### Decision 4: No new tests

The issue's Testing Strategy is documentation-only: verify `grep -rn "rteLateInjection" docs/` returns hits and internal links resolve. Behavior is already covered by `tests/unit/config/rteCopilotAuth.test.js` and the #2303 tests.

## Risks / Trade-offs

- [Docs drift if #2316 lands and the caveat sentence is not updated] → The sentence explicitly references #2316, giving the fix PR a concrete docs touchpoint.
- [Anchor link from FEATURES.md breaks if the heading changes] → Use the standard GitHub slug for the heading and verify the link target after writing.
