# Design

## Context

See proposal.md - Why. This is a documentation-only change to `.skills/create-feature/references/install-dependencies.md`. The reference is invoked by `create-feature` Step 3.6 to install project dependencies in a worktree before tests run. Every install command fetches from a package registry and requires network egress, but `restrictedProcess` denies network by default (`network: false`).

## Goals / Non-Goals

**Goals:**
- Document the network-egress requirement for the package-manager install commands in the reference.
- Make explicit that installs must be run with `network: true` or they will fail with a connection error.

**Non-Goals:**
- Changing the behavior of any install command.
- Modifying the `restrictedProcess` tool's network default.
- Adding the note to other gh-using skills.

## Decisions

- **Placement**: Add the note as a prominent callout near the top of the reference, before the install code block, so it is read before any install command is executed. This is the highest-visibility location in the document.
- **Wording**: Use the suggested wording from the issue verbatim: "The package-manager install commands in this reference fetch from package registries and require network egress. The `restrictedProcess` tool denies network by default, so these installs must be executed with `network: true` or they will fail with a connection error."
- **Alternatives considered**: Adding the note only to the gh-using skills (rejected — the install commands are a distinct network-requiring path); assuming installs always run with network enabled (rejected — the default is deny and the failure is silent).

## Risks / Trade-offs

- [Note may be missed if placed too low in the document] → Place it near the top, before the code block.
- [Wording drift from the issue's suggested text] → Use the issue's suggested wording verbatim.

## Migration Plan

No migration needed. This is a documentation change with no runtime behavior.
