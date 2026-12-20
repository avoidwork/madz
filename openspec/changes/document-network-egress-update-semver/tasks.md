# Tasks

## 1. Document Network Egress Requirement

- [ ] 1.1 Add a network-egress requirement note to the `update-semver` skill's preamble (the EXECUTION RULE / WORKTREE SCOPING block) stating that CLI commands hitting network services (`npm install`, `npm run changelog`, `gh pr create`, `gh pr merge`) must be executed with network egress enabled, because `restrictedProcess` denies network by default. Verify the note is present in `.skills/update-semver/SKILL.md`.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
