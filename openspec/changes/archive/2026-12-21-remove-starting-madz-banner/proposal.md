# Proposal

## Why

The container's login shell script (`/etc/profile.d/madz-app.sh`, written by the Dockerfile) echoes `Starting madz...` before exec'ing the Ink TUI. This message does not clear from the terminal and clutters the web relay render, leaving a stray line in the TUI output. It serves no purpose and should be removed.

## What Changes

- Remove the `echo "Starting madz..."` line from the `printf` in the Dockerfile (line 28) that writes `/etc/profile.d/madz-app.sh`.
- The generated script will still source `/etc/profile.d/madz-env.sh` when present and still `cd /app && exec node --expose-gc index.js --mode interactive` when `/app` is executable.
- No functional behavior of container startup changes; this is purely cosmetic cleanup.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. This is a pure cosmetic refactor with no spec-level behavior change, so `skip_specs: true` is set in `.openspec.yaml`.

## Non-goals

- No change to the web relay spawn logic in `src/web/sshServer.js` (it correctly spawns `/bin/bash -l`; the banner is removed at the source).
- No change to the TUI itself.

## Impact

- `Dockerfile` line 28 — the `printf` that writes `/etc/profile.d/madz-app.sh`. This is the only file changed.
- `src/web/sshServer.js` line 116 — spawns `/bin/bash -l`, which sources `/etc/profile.d/madz-app.sh`. No change needed here; the banner is removed at the source.
