# Proposal

## Why

madz's `skill` tool and its replacement `SkillsMiddleware` drop the deepagents framework's `include_tools` skill-tool disclosure affordance. Skills that declare tools in their SKILL.md frontmatter cannot hand off to those tools because the disclosure/gating layer is absent. This breaks the framework's contract that a skill can declare the tools it needs and have them disclosed and gated at call time.

## What Changes

- Parse `metadata.include_tools` from skill frontmatter in the registry and surface it on the `skill` tool's `load` action.
- Extend `SkillsMiddleware` to track skill loads (and optionally pins) and disclose the declared tools to the next model call, gating them at call time via `wrapToolCall`.
- Add `pinnedSkills` support and a `beforeModel` reload path.
- The disclosure trigger keys off `skill({ action: "load" })` calls rather than `read_file`, because madz loads skills via the `skill` tool's `load` action.

## Capabilities

### New Capabilities
- `skill-tool-disclosure`: The behavior of disclosing and gating tools declared by a skill's `include_tools` frontmatter, surfaced through the `skill` tool's `load` action and enforced by `SkillsMiddleware` at call time.

### Modified Capabilities
- `skill-tool`: The `skill` tool's `load` action SHALL surface the skill's declared `include_tools` from frontmatter metadata.
- `skills-registry`: The registry SHALL parse `metadata.include_tools` from skill frontmatter and expose it on the registered skill.

## Impact

- `src/tools/skills/index.js` — SKILL_ACTIONS = ["load", "create"] (line 25)
- `src/tools/skills/load.js` — loadSkillImpl (line 106)
- `src/agent/skillsMiddleware.js` — createSkillsMiddleware (lines 114-128)
- `src/agent/deepAgents.js` — replacement middleware wired at line 579
- Framework reference: `node_modules/deepagents/dist/langsmith-DL0J8dJr.js` (INCLUDE_TOOLS_KEY, findSkillReads, discloseSkillTools, createSkillsMiddleware)

## Non-goals

- Not changing the framework's `read_file`-based disclosure path.
- Not introducing a per-skill permission or approval system.
- Not altering the existing `skill` tool's read-only `filesystem:read` gating.
