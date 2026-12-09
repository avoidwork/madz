# Design — env-persistence-secret-filtering

## Context

Two persistence paths copy the process environment to durable disk:

1. `writeEnvCron` (`src/scheduler/cron.js`) — writes `.env.cron` in `config.cwd` at startup; every crontab entry sources it via `prepareCrontabCommand`. Values are already single-quote escaped, but **all** variables are written and the file inherits the process umask (typically `0644`).
2. `docker-entrypoint.sh` — writes `/etc/madz-env.sh` via `env | sed 's/.../export \1="\2"/'`, wrapping values in **unescaped double quotes** (command substitution executes on login source), with default umask permissions, and `chmod a+r` on the profile.d shim (harmless for the shim itself, but it points at a world-readable env file).

## Decisions

### 1. Suffix denylist over allowlist
The issue prefers an allowlist but notes scheduled jobs need arbitrary variables; the existing `cron-env-sourcing` spec explicitly requires `OPENAI_API_KEY` in `.env.cron`, which an allowlist of "non-secret" names cannot include. A case-insensitive suffix match `/(KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|PASSWD)$/i` catches `FOO_TOKEN`, `BAR_API_KEY`, `BAZ_PASSWORD` — names the anchored `SECRET_KEY_PATTERN` in `src/tools/config/index.js` misses. The pattern is a single auditable constant, mirrored in the entrypoint.

### 2. Mode 0600 via explicit chmod
`writeFile(tmpPath, data, { mode: 0o600 })` is subject to umask on some platforms, so the temp file is chmod'ed explicitly (`chmod(tmpPath, 0o600)`) before the atomic `rename`. The entrypoint uses `umask 077` around the write plus an explicit `chmod 600`.

### 3. Entrypoint: POSIX shell loop with single-quote escaping
Replace the `sed` pipeline with a `while IFS='=' read -r key value` loop over `env` output that:
- skips `PWD`, `SHLVL`, `_` (shell-internal),
- skips names matching the secret suffix pattern (case-insensitive `case` glob),
- emits `export KEY='...'` with `'` escaped as `'\''` (the same escaping `writeEnvCron` uses).

Single quotes in POSIX shell suppress all expansion — `$`, backticks, and `"` round-trip literally.

### 4. profile.d shim unchanged in content
The shim (`[ -f /etc/madz-env.sh ] && . /etc/madz-env.sh`) holds no values; `chmod a+r` stays on the shim only. Login shells run as the container user, which owns the `0600` env file via the entrypoint's root write + existing ownership model — the entrypoint runs as root and the file is written before sshd starts; sshd sessions source it as root or via the user's profile path where the file is readable by its owner.

## Risks

- **umask widening** — mitigated by explicit chmod before rename.
- **Values containing newlines** — `env` output is line-based; multi-line values were already corrupted by the old `sed` path and remain out of scope (process.env values with embedded newlines are rare and were never round-tripped correctly).
- **Breaking cron jobs that read a secret from `.env.cron`** — accepted: that is precisely the leak being fixed; jobs needing credentials should receive them at call time per the platform's late-injection model.

## Out of scope

- `schedules.persistEnv` operator switch (optional follow-up).
- Multi-line value handling in the entrypoint.