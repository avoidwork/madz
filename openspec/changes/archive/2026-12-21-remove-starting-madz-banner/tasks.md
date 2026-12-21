# Tasks

## 1. Remove the banner

- [x] 1.1 Remove the `'    echo "Starting madz..."'` line from the `printf '%s\n'` argument list in `Dockerfile` line 28 that writes `/etc/profile.d/madz-app.sh`, and verify the Dockerfile no longer contains the string `Starting madz...` (grep returns no match).
- [x] 1.2 Verify the generated `/etc/profile.d/madz-app.sh` remains a valid POSIX script that still sources `/etc/profile.d/madz-env.sh` and execs node directly, by inspecting the resulting `printf` argument list in the Dockerfile.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
