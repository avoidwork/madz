# Proposal

## Why

`writeEnvCron` (src/scheduler/cron.js) and `docker-entrypoint.sh` serialize **all** of the process environment to durable disk in cleartext: `.env.cron` in the working directory and `/etc/madz-env.sh` in the container. Injected credentials outlive the session, `/etc/madz-env.sh` is world-readable under the default umask, and the entrypoint's `sed` wraps values in unescaped double quotes — a value containing `$(cmd)` executes when a login shell sources the file. This is OWASP A05/A02: at-rest secret exposure plus a command-injection vector on login.

## What Changes

- `writeEnvCron` skips environment variables whose names match a secret suffix pattern `/(KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|PASSWD)$/i` before writing `.env.cron`.
- `.env.cron` is written with mode `0600` (temp file created with `0600`, chmod applied explicitly before the atomic rename so umask cannot widen it).
- `docker-entrypoint.sh` replaces the `sed`-based double-quote dump with a POSIX shell loop emitting `export KEY='...'` with single-quote escaping (`'` → `'\''`), skipping shell-internal variables and secret-suffix variables.
- `/etc/madz-env.sh` is created with mode `0600`; the profile.d shim stays world-readable but contains no values.
- New tests in `tests/unit/scheduler/cron.test.js`: secret filtering and `0600` mode assertions.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `cron-env-sourcing`: `.env.cron` gains two requirement-level behaviors — secret-suffix variables are excluded from the file, and the file is created with owner-only `0600` permissions.

## Impact

- `src/scheduler/cron.js` — `writeEnvCron` filtering and file mode.
- `docker-entrypoint.sh` — env dump rewritten as a quoting shell loop; `/etc/madz-env.sh` mode `0600`.
- `tests/unit/scheduler/cron.test.js` — two new test cases.
- No API, config, or dependency changes. Scheduled jobs still receive all non-secret variables.

## Non-goals

- An operator-facing `schedules.persistEnv: false` switch (optional follow-up per the issue).
- Replacing the suffix denylist with a full allowlist — `OPENAI_API_KEY` and similar are required by the existing cron-env-sourcing spec, so an allowlist would break scheduled jobs.
- Changing how the profile.d shim works (it holds no values; only the sourced file does).