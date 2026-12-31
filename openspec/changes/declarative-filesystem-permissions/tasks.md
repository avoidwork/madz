# Tasks: Declarative Filesystem Permissions

## Implementation

- [x] Add `permissions` field to `AgentSchema` in `src/config/schemas/agent.js`
- [x] Pass `config.agent.permissions` to `createDeepAgent()` in `src/agent/deepAgents.js`
- [x] Replace hardcoded `permissions: []` with `config.agent.permissions` in `createEvictionAwareFilesystemMiddleware` call
- [x] Write unit tests for the permissions schema (`tests/unit/agentPermissions.test.js`)
- [x] Verify existing tests pass (no regression)