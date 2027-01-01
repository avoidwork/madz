# Proposal

## Why

`createSkillsMiddleware` discloses a skill's `include_tools` to the model and gates them at call time, but those tools are constructed outside the orchestrator's permission plumbing. A skill-declared tool is never checked against `sandbox.permissions`, so an operator who denies `network:outbound` can still be bypassed by a skill that declares a tool performing an outbound request. The permissions list already exists and is already threaded through `createDeepAgent` — it simply does not reach the skills middleware.

## What Changes

- Add a `sandboxPermissions` option (the enabled capability list, `string[]`) to `createSkillsMiddleware`. The existing `permissions` option (filesystem pinning rules) is unchanged.
- Enforce permissions on disclosed skill tools in `wrapToolCall`: resolve the tool's required permissions (skill-declared → `TOOL_PERMISSIONS` for known tools → conservative fallback), and refuse the invocation with a tool error naming the tool and the missing permission when a requirement is not granted.
- Fail closed: when the enabled list is non-empty and a requirement cannot be resolved (unknown tool or unknown permission name), refuse the tool and log a warning.
- Preserve backwards compatibility: an empty/omitted `sandboxPermissions` list allows all skill tools, as today.
- Wire `config.sandbox.permissions` into both `createSkillsMiddleware` call sites in `src/agent/deepAgents.js` (orchestrator and subagent definitions).
- Add unit tests for the enforcement matrix and an integration test proving a refusal reaches the agent as a tool error rather than a crash.

## Capabilities

### New Capabilities

- `skill-tool-permissions`: Declarative capability-permission enforcement on skill-declared tools disclosed via `include_tools` — requirement resolution, fail-closed defaults, per-invocation checking, and refusal semantics.

### Modified Capabilities

<!-- None: skill-tool-disclosure's requirements are unchanged; enforcement is a new capability layered on its gate. -->

## Impact

- **Code:** `src/agent/skillsMiddleware.js` (new option + enforcement in `wrapToolCall`), `src/agent/deepAgents.js` (both call sites pass `config.sandbox.permissions`; `createSubagentDefinitions` threads the list).
- **Tests:** `tests/unit/skillsMiddleware.test.js` (new cases), `tests/integration/` (refusal-as-tool-error test).
- **Dependencies:** none new. `TOOL_PERMISSIONS` is imported from `src/tools/index.js` (no import cycle: tools does not import the agent layer).
- **Security:** closes a permission-bypass path; enforcement fails closed and runs on every invocation, so runtime revocation takes effect.

## Non-goals

- Changing built-in tool registration gating in `src/tools/index.js` (already enforced at construction).
- Changing the existing filesystem pinning `permissions` rules semantics.
- New frontmatter schema fields — `permissions` already exists in `SkillMetadataSchema`.
- Enforcing permissions at the tool registry (rejected in the issue: double-enforcement with built-in tools).