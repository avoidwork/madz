# Design: subagent-fork-mode-toggle

## Architecture

This change touches three layers: config schema, config.yaml, and the agent definition-construction site. No new modules or subsystems are introduced.

```
config.yaml (agent.subagentForkMode: false)
        │
        ▼
src/config/schemas/agent.js (Zod: subagentForkMode: z.boolean().default(false))
        │
        ▼
src/agent/deepAgents.js :: createSubagentDefinitions()
        │
        ▼  post-construction: if (!config.agent?.subagentForkMode && definition.mode === "fork") delete definition.mode
        │
        ▼
deepagents SDK (receives definitions without mode when toggle is off)
```

## Decisions

### 1. Strip location: post-construction in `createSubagentDefinitions`

**Choice:** Delete `mode` after the definition object is fully assembled (after the spread of `agentDef` and assignment of computed fields).

**Rationale:** The definition is built via `{ ...agentDef, description, model, tools, middleware }`. Stripping before the spread would require intercepting `agentDef` (shared source data). Stripping after ensures we only mutate the output copy, not the cached source. It also means the strip is a single `delete` statement at the end of the map callback — minimal surface area.

### 2. Read from `config.agent?.subagentForkMode`

**Choice:** Read the toggle from the `config` parameter already passed into `createSubagentDefinitions`.

**Rationale:** The function already receives the full resolved config object. No additional imports or module-level caching needed. The config is loaded once at startup via `loadConfig()` and passed through.

### 3. Async subagents excluded

**Choice:** Do not apply the toggle to `createAsyncSubagentDefinitions`.

**Rationale:** Async subagents are remote Agent Protocol agents. Their `mode` field comes from the operator's explicit per-entry config (`subAgentsAsync.<name>.mode`). Stripping it would break the operator's intent for remote agents. The toggle governs only inline (local) subagent definitions.

### 4. No env-var override

**Choice:** Config.yaml only, no environment variable.

**Rationale:** Project HARD RULE — everything modeled in config.yaml with Zod validation. Env var names must NOT carry the MADZ_ prefix. This field is a simple boolean with no secret material, so config.yaml is the natural home.

## Data Flow

1. `loadConfig()` parses `config.yaml` through the root Zod schema, which includes `AgentSchema`.
2. `AgentSchema` validates `subagentForkMode` as `z.boolean().default(false)`.
3. `createDeepAgentsOrchestrator()` calls `createSubagentDefinitions(allTools, model, skillRegistry, config, ...)`.
4. Inside the map callback, after the definition object is built, check `config.agent?.subagentForkMode`:
   - `false`/`undefined`: `delete definition.mode` if `definition.mode === "fork"`
   - `true`: no-op
5. The cleaned definitions array is passed to `createDeepAgent({ subagents: allSubagentDefinitions })`.

## Testing Strategy

Unit tests in `tests/unit/deepAgents.test.js`:
- Mock `getAllAgents` to return a definition with `mode: "fork"`
- Call `createSubagentDefinitions` with config `{ agent: { subagentForkMode: false } }` → assert no `mode` on output
- Call with `{ agent: { subagentForkMode: true } }` → assert `mode: "fork"` preserved
- Call with a definition lacking `mode` → assert unaffected
- Assert other fields (tools, middleware, description) intact after strip