# Proposal

## Why

The `create-feature/references/install-dependencies.md` skill runs package-manager install commands (npm/pnpm/yarn/bun install, pip, cargo, go mod download, bundle install) that fetch from registries and require network egress. In the madz container, the `restrictedProcess` tool denies network by default, so these installs fail with a connection error unless the agent passes `network: true`. The skill does not document this requirement, so installs fail silently and abort the pipeline.

## What Changes

- Add a network-egress requirement note to `create-feature/references/install-dependencies.md`.
- The note states that the package-manager install commands fetch from package registries and require network egress.
- It explains that `restrictedProcess` denies network by default, so installs must be executed with `network: true` or they will fail with a connection error.

## Capabilities

### New Capabilities

None. This is a documentation-only change with no spec-level behavior change.

### Modified Capabilities

None. No existing capability's requirements change.

## Impact

- **Files**: `.skills/create-feature/references/install-dependencies.md`
- **Dependencies**: None
- **Systems**: The `create-feature` skill pipeline (Step 3.6 dependency install)

## Non-goals

- Not changing the behavior of any install command.
- Not modifying the `restrictedProcess` tool's network default.
- Not adding the note to other gh-using skills (separate concern).
