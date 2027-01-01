# Design: per-subagent-interrupton-overrides

## Architecture

The feature follows the established per-subagent config pattern (temperature, reasoning) exactly. A new Zod schema defines the config shape, the loader resolves it from YAML and env vars, and `createSubagentDefinitions()` reads it alongside the existing per-agent overrides.

## Data Flow

```
config.yaml / env vars
        │
        ▼
  SubAgentsInterruptOnSchema (Zod validation)
        │
        ▼
  config.subAgentsInterruptOn (resolved object)
        │
        ▼
  createSubagentDefinitions() reads config.subAgentsInterruptOn?.[agentDef.name]
        │
        ▼
  definition.interruptOn = <array> (when configured)
        │
        ▼
  Startup validation: empty interruptOn + write-capable tools → error
```

## Schema Design

```js
// src/config/schemas/subAgentsInterruptOn.js
import { z } from "zod";

export const SubAgentsInterruptOnSchema = z
  .record(z.string(), z.array(z.string()))
  .default({});
```

This mirrors `SubAgentsTemperatureSchema` and `SubAgentsReasoningSchema` exactly. The record type allows dynamic agent names as keys. The array-of-strings value represents the tool names that trigger interrupts for that subagent.

## Definition-Construction Site

In `createSubagentDefinitions()` (line ~135 of `src/agent/deepAgents.js`), after reading temperature and reasoning:

```js
const agentInterruptOn = config.subAgentsInterruptOn?.[agentDef.name];
```

When `agentInterruptOn !== undefined`, set `definition.interruptOn = agentInterruptOn`. This is a simple conditional — no transformation needed.

## Security Validation

After all subagent definitions are built, iterate and validate:

```js
for (const def of subagentDefinitions) {
  if (Array.isArray(def.interruptOn) && def.interruptOn.length === 0) {
    const writeTools = def.tools.filter(t => hasWriteCapability(t));
    if (writeTools.length > 0) {
      throw new Error(
        `Subagent "${def.name}" has interruptOn: [] but carries write-capable tools: ${writeTools.map(t => t.name).join(", ")}. ` +
        `An empty interruptOn is only allowed on subagents without write-capable tools.`
      );
    }
  }
}
```

Write capability is determined by checking whether the tool's permission requirements include `filesystem:write` or `process:spawn`. The existing `sandbox.permissions` config and tool classification data provide this information.

## Trade-offs

1. **Replacement vs. additive**: The override replaces the orchestrator's list entirely. This is simpler and matches the issue spec. An additive merge would require the orchestrator to expose its list to subagents, adding coupling.

2. **Startup vs. runtime validation**: Validation runs at startup, not at dispatch time. This catches misconfiguration early and avoids surprising the operator mid-run.

3. **Non-existent agents**: Overrides for agents not in the definition list are silently ignored. This avoids breaking config when agents are added/removed.

4. **No transitive propagation**: The override applies to the immediate subagent only. Nested subagents inherit from their parent, not from the orchestrator's config. This keeps the mental model simple.