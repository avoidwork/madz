# Design: Declarative Filesystem Permissions

## Architecture

The feature extends the existing config schema system and wires the new field into two enforcement points:

1. **SDK-level enforcement:** `createDeepAgent({ permissions })` — the deepagents SDK enforces path-based read/write restrictions on all filesystem operations the agent performs through its tools.

2. **Middleware-level enforcement:** `createEvictionAwareFilesystemMiddleware({ permissions })` — madz's custom filesystem middleware enforces the same restrictions at the state level, providing defense in depth.

## Data Flow

```
config.yaml (agent.permissions)
  → AgentSchema (zod validation, default [])
    → loadConfig() → config.agent.permissions
      → createDeepAgent({ permissions })
      → createEvictionAwareFilesystemMiddleware({ permissions })
```

## Schema Design

The `permissions` field uses `z.array(z.any())` because:
- The deepagents SDK owns the permission object shape (each entry has `paths`, `read`, `write` fields)
- Over-constraining in madz would create a maintenance burden
- SDK updates may add new fields without requiring madz changes

## Relationship to sandbox.permissions

| Field | Controls | Layer |
|-------|----------|-------|
| `sandbox.permissions` | Tools, subagents | Tool/subagent level |
| `agent.permissions` | Orchestrator agent | Agent/middleware level |

These are independent. An operator can restrict the orchestrator without affecting subagents, or vice versa.

## Backward Compatibility

- Default value is `[]` (empty array = no restrictions)
- Existing configs without `agent.permissions` continue to work unchanged
- The `createDeepAgent` SDK silently ignores unknown parameters in older versions