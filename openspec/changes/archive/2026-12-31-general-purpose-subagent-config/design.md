# Design

## Context

See proposal.md — Why. madz hardcodes `generalPurposeAgent: false` at the
`createDeepAgent` call in `src/agent/deepAgents.js` (~line 983). The deepagents
library (1.17.0+) already implements full injection when the option is true:
the `general-purpose` spec is built from the orchestrator's model,
`effectiveTools`, and the merged custom middleware stack (verified in the
library dist). The one madz-side integration point is `subagentNames`
(~line 858), derived from `allSubagentDefinitions`, which feeds interpreter
allowlist validation in `src/agent/interpreterSubagents.js`.

## Goals / Non-Goals

**Goals:**
- A schema-validated `agent.generalPurposeAgent` flag, default `false`.
- Strict no-op when off; library-native injection when on.
- Interpreter allowlist consistency with the flag state.

**Non-Goals:**
- madz-side tool filtering or middleware customization for the gp subagent.
- Pre-validating duplicate `general-purpose` names against custom definitions.
- Per-subagent interrupt policies (issue #2873).

## Decisions

1. **Flag lives on `AgentSchema` next to `subagentForkMode`/`interpreterSubagents`.**
   Follows the established opt-in agent-flag pattern (schema default +
   config.yaml documentation). Alternative: a separate config section —
   rejected, the flag is agent-runtime scope like its neighbors.

2. **Passthrough only; no madz-side gp spec construction.** The library builds
   the gp spec with the orchestrator's model/tools/permissions and merges the
   custom middleware stack itself. Constructing a madz-side spec would
   duplicate library behavior and drift across upgrades. Alternative: inject a
   custom gp definition through `subagents` — rejected for the same reason,
   plus it would collide with the library's own injection.

3. **`subagentNames` gains `general-purpose` conditionally on the flag.**
   `buildInterpreterSubagentOptions` validates allowlist entries against the
   names list; without the conditional inclusion,
   `interpreterSubagents: ["general-purpose"]` would throw "unknown subagent"
   even when the subagent exists. Alternative: special-case the name in the
   validator — rejected, it would decouple validation from actual availability.

4. **Duplicate-name collision left to the library.** If a user defines a custom
   subagent named `general-purpose` and enables the flag, deepagents throws
   "Duplicate subagent name" — a clear, actionable error. madz's built-in
   definitions never use that name. Alternative: pre-validate at build time —
   rejected as redundant.

## Risks / Trade-offs

- [Enabling adds a subagent description to the task tool's `{available_agents}`
  list, slightly changing the orchestrator prompt] → Only affects opt-in users;
  default behavior untouched.
- [Flag on + allowlist entry while flag off throws "unknown subagent"] →
  Correct, spec'd behavior; the error message names the unknown subagent.
- [Library upgrade changes gp injection semantics] → Passthrough design means
  madz tracks the library's behavior by construction; tests pin the option
  plumbing, not the library internals.

## Migration Plan

No migration. Default `false` preserves current behavior; rollback is removing
the flag from config.