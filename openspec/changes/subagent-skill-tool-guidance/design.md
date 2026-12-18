# Design

## Context

See proposal.md - Why. `createSubagentDefinitions` (`src/agent/deepAgents.js`) builds each sync subagent's `middleware` array with only `createEvictionAwareFilesystemMiddleware(...)`. The orchestrator wires `createSkillsMiddleware` only into its own middleware list, passing `orchestratorTools` as the tools resolver. `createSkillsMiddleware` (`src/agent/skillsMiddleware.js`) accepts `{ registry, sources, tools }` and injects `SKILLS_SYSTEM_PROMPT` directing the agent to the `skill` tool.

## Goals / Non-Goals

**Goals:**
- Wire `createSkillsMiddleware` into each sync subagent's `middleware` array.
- Pass the subagent's own `filteredTools` as the tools resolver.
- Thread the discovered skill source paths into `createSubagentDefinitions`.
- Add a unit test asserting the skills middleware is present exactly once per subagent.

**Non-Goals:**
- Changing the orchestrator's skills middleware wiring.
- Modifying async subagent definitions (remote agents must not carry middleware).
- Changing `createSkillsMiddleware` or `src/tools/index.js`.

## Decisions

- **Add `sources` as an optional parameter to `createSubagentDefinitions`.** The function already receives `skillRegistry`; it needs the skill source paths to build the middleware's locations section. Defaulting to `[]` keeps existing callers and tests backward-compatible.
- **Guard the middleware with `sources.length > 0`.** Mirror the orchestrator's `skillPaths.length > 0` guard so the skills prompt is not injected when no skills are configured. The `skillRegistry` is always present, but the sources list is the signal for whether skills exist.
- **Pass `filteredTools` as the tools resolver.** The orchestrator passes `orchestratorTools`; subagents must resolve `include_tools` disclosure against their own tool set. Using `filteredTools` (already computed per-subagent) is the correct per-subagent resolver.
- **Async subagents excluded.** `createAsyncSubagentDefinitions` produces remote definitions that must not carry middleware; the change is scoped to sync subagents only.

## Risks / Trade-offs

- [Duplicate skills prompt injection] → The test asserts exactly one `SkillsMiddleware` entry per subagent; deepagents' `mergeMiddlewareStack` keys on middleware name, so a duplicate would stack and be caught.
- [Empty skills section when no skills configured] → Guarded by `sources.length > 0`, matching the orchestrator.
- [Backward compatibility of the new parameter] → `sources` defaults to `[]`; existing callers that omit it continue to work.
