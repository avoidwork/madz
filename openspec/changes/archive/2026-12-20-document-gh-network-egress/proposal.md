# Proposal

## Why

The skills that shell out to `gh` (GitHub CLI) do not document that these commands require network egress. In the madz container, the `restrictedProcess` tool denies network by default (`network: false`), so `gh` calls fail with `error connecting to api.github.com` unless the agent passes `network: true`. This causes silent failures in the issue/PR pipeline.

## What Changes

- Add a network-egress requirement note to the preamble (EXECUTION RULE block) of the 8 skills that shell out to `gh`.
- The note is a requirement, not a suggestion, and states that shell commands calling `gh` (or any network service) must be executed with network egress enabled.
- For skills with a WORKTREE SCOPING block (scan-issues, update-semver, create-feature), also add the note there.
- No behavior changes; documentation only.

## Capabilities

This is a documentation-only change. No spec-level behavior changes, so `skip_specs: true` is set in `.openspec.yaml`.

## Non-goals

- Not adding the note to skills that do not shell out to `gh` (git-tag, purge-branches, openspec-* skills).
- Not making it a blanket "always enable network" rule (would disable the default-deny security guard).

## Impact

- Affected files: `.skills/*/SKILL.md` for create-issue, fix-issue, commit-push, scan-issues, update-pr, update-semver, create-feature, review-code.
- No code, API, or dependency changes.
