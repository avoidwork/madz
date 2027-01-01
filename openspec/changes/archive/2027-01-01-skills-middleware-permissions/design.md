# Design

## Context

See proposal.md — Why. `createSkillsMiddleware` (`src/agent/skillsMiddleware.js`) already gates disclosed skill tools at call time in `wrapToolCall`: when `request.tool === undefined` and the tool name is in `_skillToolsDisclosed`, it resolves the tool from the resolver and forwards the request with the tool attached. That gate is the enforcement point. Built-in tools are gated at construction in `buildToolConfig` (`src/tools/index.js`) via `TOOL_PERMISSIONS` and an `enabledSet` built from `config.sandbox.permissions`. The enabled list is a flat `string[]` of capability names (`PermissionSchema` in `src/skills/types.js`: `filesystem:read`, `filesystem:write`, `filesystem:exec`, `network:outbound`, `process:spawn`, `env:read`). Skill entries in `SkillRegistry` carry full frontmatter on `metadata`, including `permissions` (already in `SkillMetadataSchema`).

## Goals / Non-Goals

**Goals:**
- Enforce the enabled capability list on disclosed skill tools at call time, failing closed.
- Keep the existing filesystem pinning `permissions` option and its behavior untouched.
- Keep every existing test green without modification (new option defaults to allow-all).

**Non-Goals:**
- No changes to built-in tool registration gating, the registry, or the frontmatter schema.
- No caching of permission decisions across invocations.

## Decisions

1. **New option name `sandboxPermissions` (string[]) instead of overloading `permissions`.**
   The existing `permissions` option holds filesystem pinning rules (`{operations, paths, mode}[]`) — a different shape and semantics. Overloading would require shape-sniffing and risks breaking pinning. Alternative rejected: shape detection (fragile, ambiguous for empty arrays).

2. **Enforce inside the existing `wrapToolCall` gate, after tool resolution.**
   The gate already identifies disclosed skill tools and resolves them; adding the check there means one enforcement point, per-invocation by construction. Alternative rejected: enforcing at disclosure time in `wrapModelCall` (violates the per-invocation requirement — a revoked permission would not take effect).

3. **Requirement resolution order: skill-declared → `TOOL_PERMISSIONS` → fail closed.**
   (a) The disclosing skill's `metadata.permissions` (from `registry.get(includeName)`) when non-empty; (b) `TOOL_PERMISSIONS[toolName]` imported from `src/tools/index.js` for known built-in tools; (c) when neither resolves and the enabled list is non-empty, refuse + `logger.warn`. An empty enabled list short-circuits to allow-all before resolution. Alternative rejected: requiring skills to always declare permissions (breaks existing skills and the conservative-default constraint from the issue).

4. **Unknown permission names fail closed.**
   A requirement containing a name outside `PermissionSchema` is treated as unresolvable: refuse + log. This matches the issue's "fail closed" security posture.

5. **Refusal returns a `ToolMessage` with `status: "error"`** naming the tool and the missing permission(s), constructed in `wrapToolCall` instead of calling the handler. LangGraph surfaces it to the model as a tool error — no crash. The message names only the missing permissions, never the caller's full list.

6. **`createSubagentDefinitions` gains a `sandboxPermissions` parameter** (default `[]`), passed at both `createSkillsMiddleware` call sites in `src/agent/deepAgents.js` from `config.sandbox.permissions || []`. The existing `permissions` parameter (pinning rules) is unchanged. Alternative rejected: reusing the `permissions` parameter (same collision as decision 1).

7. **Direct import of `TOOL_PERMISSIONS` from `src/tools/index.js`.**
   Verified no import cycle: `src/tools/index.js` imports tool modules and `src/skills/index.js`, but nothing in that graph imports `src/agent/skillsMiddleware.js`.

## Risks / Trade-offs

- [Importing `src/tools/index.js` pulls the full tool graph into the middleware's module graph] → Acceptable: `deepAgents.js` already imports it; the middleware is only loaded within the agent layer.
- [Fail-closed default may refuse custom/MCP skill tools when any permission is configured] → Intended per the issue ("an undeclared skill tool must not silently gain access"); the warning log names the tool so operators can declare permissions in the skill frontmatter.
- [Skill-declared permissions could under-declare a tool's real needs] → Accepted: declaration is the skill author's contract; built-in tools still resolve via `TOOL_PERMISSIONS`.
- [`createSubagentDefinitions` signature change] → Additive parameter with a default; existing callers/tests unaffected.