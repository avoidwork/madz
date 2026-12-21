# Design

## Context

See proposal.md - Why. The Dockerfile at line 28 uses a `printf '%s\n'` with a series of single-quoted arguments to write `/etc/profile.d/madz-app.sh`. The current argument list includes `'    echo "Starting madz..."'`, which produces the stray banner in the login shell output.

## Goals / Non-Goals

**Goals:**
- Remove the `echo "Starting madz..."` line from the generated `/etc/profile.d/madz-app.sh`.
- Keep the generated script a valid POSIX `#!/bin/sh` script that still sources `/etc/profile.d/madz-env.sh` and execs node directly.

**Non-Goals:**
- No change to `src/web/sshServer.js` spawn logic.
- No change to the TUI.

## Decisions

- **Remove the banner at the source (the Dockerfile-generated script) rather than in the web relay spawn logic.** Rationale: the banner is emitted by the login shell for all shells, not just the web relay. Removing it at the source ensures it is gone everywhere. Alternative considered: filtering the banner in `src/web/sshServer.js` — rejected because it is a workaround that leaves the banner in other login shells and adds fragile output-parsing logic.
- **Use `skip_specs: true`.** This is a pure cosmetic refactor with no spec-level behavior change. No requirement is invented to satisfy validation.

## Risks / Trade-offs

- [Removing a line from the `printf '%s\n'` argument list could break the generated script] → The remaining arguments are each single-quoted and independent; removing one line leaves the script syntactically valid. Verified by inspecting the resulting argument list.
- [A stray blank line could be introduced] → No blank line is added; the adjacent arguments are unchanged.
