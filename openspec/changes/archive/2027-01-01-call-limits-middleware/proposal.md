# Proposal

## Why

Agents can enter runaway loops — excessive model calls or unbounded tool invocations — that waste API credits and delay (or prevent) task completion. Operators currently have no declarative way to cap these. The existing `loopDetection` config detects repetitive patterns but does not enforce hard ceilings. A `callLimits` section provides operator-configurable runaway protection with minimal overhead.

## What Changes

- New `callLimits` config section with four optional positive-integer fields: `modelRunLimit`, `modelThreadLimit`, `toolRunLimit`, `toolThreadLimit`
- New Zod schema `src/config/schemas/callLimits.js` exporting `CallLimitsSchema`
- Wiring into `ConfigSchema`, `schemas/index.js`, and `config.yaml`
- Conditional middleware registration in `src/agent/deepAgents.js`: when any limit is configured, register `modelCallLimitMiddleware` and/or `toolCallLimitMiddleware` from the `langchain` package
- Thread-level limits gated on checkpointer presence (thread state requires persistence)
- Unit tests for the schema and middleware registration logic

## Non-goals

- Per-tool-specific limits (future enhancement)
- Dynamic runtime overrides via middleware context
- TUI display of call-limit status
- Changes to summarization or token-budget middleware

## Capabilities

### New Capabilities
- `call-limits`: Per-run and per-thread model and tool call limit enforcement via configurable middleware registration

### Modified Capabilities
(none)

## Impact

- **Config**: New `callLimits` section in `config.yaml` and `ConfigSchema`
- **Agent**: `src/agent/deepAgents.js` gains conditional middleware registration
- **Dependencies**: `langchain` package promoted from transitive peer dep to explicit dependency
- **Tests**: New test files in `tests/unit/config/schemas/` and `tests/unit/agent/`
- **Backward compatibility**: Fully backward-compatible — absent config means no limits, no middleware registered