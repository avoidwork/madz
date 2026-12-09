# Tasks — env-persistence-secret-filtering

## 1. Implementation

- [ ] 1.1 Add `SECRET_ENV_SUFFIX` pattern `/(KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|PASSWD)$/i` to `src/scheduler/cron.js` and skip matching variables in `writeEnvCron` (with a debug log line, matching the existing invalid-name skip style).
- [ ] 1.2 Write the `.env.cron` temp file with `{ mode: 0o600 }` and `chmod(tmpPath, 0o600)` before the atomic rename so the final file is owner-only regardless of umask.
- [ ] 1.3 Rewrite the env dump in `docker-entrypoint.sh` as a POSIX shell loop: skip `PWD`, `SHLVL`, `_`; skip names matching the secret suffix pattern (case-insensitive); emit `export KEY='...'` with `'` escaped as `'\''`; write `/etc/madz-env.sh` with mode `0600` (umask 077 + explicit chmod). Keep the profile.d shim world-readable and value-free.

## 2. Tests

- [ ] 2.1 Add test "does not persist variables that look like secrets" to `tests/unit/scheduler/cron.test.js` — set `FOO_TOKEN`, `BAR_API_KEY`, `BAZ_PASSWORD`, assert none appear in `.env.cron`.
- [ ] 2.2 Add test "writes .env.cron with mode 0600" — `statSync(envPath).mode & 0o777 === 0o600`.

## 3. Verification

- [ ] 3.1 `npm run test` passes (all existing `writeEnvCron` and cron tests included).
- [ ] 3.2 `npm run lint` passes.
- [ ] 3.3 Application starts without crashing (`npm start` smoke check).