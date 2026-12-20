# Proposal

## Why

The `update-semver` skill runs CLI commands that require network egress (`npm install`, `npm run changelog`, `gh pr create`, `gh pr merge`) but does not document that these must be executed with network egress enabled. In the madz container, the `restrictedProcess` tool denies network by default, so these commands fail with connection errors unless the agent passes `network: true`.

## What Changes

- Add a network-egress requirement note to the `update-semver` skill's preamble (the EXECUTION RULE / WORKTREE SCOPING block).
- The note states that CLI commands in this skill that hit network services (`npm install`, `npm run changelog`, `gh pr create`, `gh pr merge`) must be executed with network egress enabled, because `restrictedProcess` denies network by default.
- No behavior changes; documentation only.

## Capabilities

This is a documentation-only change. No spec-level behavior changes, so `skip_specs: true` is set in `.openspec.yaml`.

## Non-goals

- Not adding the note to every individual bash block (too noisy; the preamble is the established place for cross-cutting execution rules).
- Not making it a blanket "always enable network" rule (would disable the default-deny security guard).

## Impact

- Affected file: `.skills/update-semver/SKILL.md`.
- No code, API, or dependency changes.
