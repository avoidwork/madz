# Proposal

## Why

The HITL interrupt system uses a generic approve/deny model for all tools. Tools with meaningful intermediate outcomes (e.g., "approve-with-modification", "approve-for-session") cannot express their valid decision set, forcing nuanced human intent into a boolean. This is an authorization surface: the resume path must validate strictly and fail closed.

## What Changes

- Add a new `interrupt` configuration section to `config.yaml` with a Zod schema modeling per-tool `allowedDecisions`.
- Create a pure decision-validation module (`src/shared/decisionValidation.js`) that checks incoming decisions against the declared allowed set.
- Enhance `src/stream/interrupt.js` to pass through `allowedDecisions` from the interrupt payload to the client.
- Add resume-path validation that refuses any decision not in the tool's declared set.
- Reject empty `allowedDecisions` arrays at construction time (a bug guard).
- Preserve backward compatibility: tools with no declaration keep approve/deny behaviour.

## Non-goals

- Changing TUI rendering logic (the TUI receives the field but rendering is separate).
- Modifying the `clarify` tool's existing choices mechanism.
- Adding environment variable overrides (HARD RULE: config.yaml only, no MADZ_ prefix).
- Changing LangGraph's internal `Command({ resume })` mechanics.

## Capabilities

### New Capabilities

- `hitl-decision-validation`: Per-tool allowed decisions for HITL interrupts, including the validation module, interrupt payload enhancement, and resume-path enforcement.

### Modified Capabilities

(none — no existing spec-level behaviour changes)

## Impact

- **Config**: New `interrupt:` section in `config.yaml`, new Zod schema file, wired into root `ConfigSchema`.
- **Stream**: `src/stream/interrupt.js` gains `allowedDecisions` passthrough.
- **Shared**: New `src/shared/decisionValidation.js` module.
- **Tests**: New unit tests for validation; existing interrupt tests extended.
- **Dependencies**: None (no new packages).