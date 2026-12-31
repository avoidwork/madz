# Proposal: Declarative Filesystem Permissions

## Summary

Add a `agent.permissions` config field that declaratively restricts which filesystem paths the orchestrator agent and its filesystem middleware can read/write, using the deepagents SDK's native `permissions` parameter (v1.9.1+).

## Motivation

Currently, filesystem access restrictions are configured via `sandbox.permissions` which controls tool-level and subagent-level restrictions. The orchestrator agent itself has no declarative permission configuration — its filesystem middleware is hardcoded with `permissions: []` and the `createDeepAgent` call does not pass a `permissions` parameter.

This feature adds a config-driven way to sandbox the orchestrator's file access without modifying code.

## Approach

1. Add `permissions: z.array(z.any()).default([])` to `AgentSchema` in `src/config/schemas/agent.js`
2. Pass `config.agent.permissions` to the `createDeepAgent()` call in `src/agent/deepAgents.js`
3. Replace the hardcoded `permissions: []` in the orchestrator's `createEvictionAwareFilesystemMiddleware` call with `config.agent.permissions`

## Scope

- **Included:** Orchestrator-level permissions via `agent.permissions` config
- **Excluded:** Subagent permissions (already handled via `sandbox.permissions`), tool-level permissions (already handled via `sandbox.permissions`)

## Trade-offs

- Using `z.any()` for permission objects avoids over-constraining the schema and prevents breakage on SDK updates
- Empty array default preserves backward compatibility (no restrictions)
- Double enforcement (SDK + middleware) provides defense in depth