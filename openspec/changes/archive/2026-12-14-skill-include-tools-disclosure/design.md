# Design

## Context

See proposal.md - Why. madz replaced deepagents' `createSkillsMiddleware` with a prompt-injection-only version that only implements `wrapModelCall` (src/agent/skillsMiddleware.js lines 114-128). It has no `beforeModel`, `wrapToolCall`, or `_skillToolsDisclosed` state. Skills are loaded via the `skill` tool's `load` action rather than `read_file`, so the framework's `findSkillReads` disclosure trigger (which keys off `read_file`) never fires.

## Goals / Non-Goals

**Goals:**
- Parse `metadata.include_tools` from skill frontmatter in the registry and surface it on the `skill` tool's `load` action.
- Extend `SkillsMiddleware` to track skill loads and disclose/gate declared tools at call time.
- Add `pinnedSkills` support and a `beforeModel` reload path.

**Non-Goals:**
- Not changing the framework's `read_file`-based disclosure path.
- Not introducing a per-skill permission or approval system.

## Decisions

**Decision 1: Key the disclosure trigger off `skill({ action: "load" })` rather than `read_file`.**
The framework's `findSkillReads` keys off `read_file` tool calls (node_modules/deepagents/dist/langsmith-DL0J8dJr.js line 6267). Because madz loads skills via the `skill` tool's `load` action, the fix must watch `skill({ action: "load" })` calls (or the registry's `getSkillBody`) instead. This is the critical insight that differentiates this fix from a naive port of the framework middleware.

**Decision 2: Surface `include_tools` on the `load` action result.**
`loadSkillImpl` returns `{ name, body, directory, files }` (src/tools/skills/load.js line 106) but never surfaces parsed frontmatter metadata. We parse `metadata.include_tools` from the frontmatter in the registry and surface it on the load result.

**Decision 3: Extend `createSkillsMiddleware` with `beforeModel`, `wrapToolCall`, and `_skillToolsDisclosed` state.**
Following the framework's `createSkillsMiddleware` (node_modules/deepagents/dist/langsmith-DL0J8dJr.js lines 6619-6678), which implements `beforeModel`/`wrapModelCall`/`wrapToolCall`.

## Risks / Trade-offs

- [Double disclosure] → Ensure the middleware tracks disclosure state and does not re-disclose on every model call.
- [Gating breaks existing tool calls] → Only gate tools that were declared via `include_tools`; leave all other tools unaffected.
- [Framework API drift] → The framework reference is a bundled dist file; pin behavior to the observed API surface.
