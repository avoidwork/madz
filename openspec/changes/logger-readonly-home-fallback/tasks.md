# Tasks

## 1. Load-time writability probe

- [ ] 1.1 Augment the directory check in `src/shared/logger.js` so that after `mkdirSync` succeeds, an actual write probe (open a uniquely-named probe file in append mode, close, unlink) determines writability; on failure fall back to `os.tmpdir()/madz/logs` with the same probe, then to silent mode. Verify: `node --test tests/unit/logger.test.js` passes with the new fallback tests (task 3.1, 3.2).
- [ ] 1.2 Add JSDoc (`@param`, `@returns`) to the new/changed probe function. Verify: `npm run lint` passes.

## 2. Async write fallback on pino streams

- [ ] 2.1 Attach `error` listeners to the info/error write streams in `src/shared/logger.js`; on EROFS/EACCES destroy the failing stream and swap in a dev-null (or silent) sink, guarded by a `degraded` flag for idempotency. Verify: `node --test tests/unit/logger.test.js` passes and no unhandled 'error' event escapes (task 3.3 covers the degrade-to-silent case).

## 3. Fallback-matrix tests

- [ ] 3.1 Add test to `tests/unit/logger.test.js`: unwritable primary dir falls back to tmpdir (chmod 0o555 simulation, skip when euid is 0). Verify: `node --test tests/unit/logger.test.js` passes.
- [ ] 3.2 Add test: existing-but-read-only dir (directory pre-created, then chmod 0o555) falls back to tmpdir. Verify: `node --test tests/unit/logger.test.js` passes.
- [ ] 3.3 Add test: tmpdir also unwritable degrades to silent rather than throwing. Verify: `node --test tests/unit/logger.test.js` passes.

## 4. Integration verification

- [ ] 4.1 Run `npm run lint` and `npm run coverage`; confirm the restrictedProcess suite no longer emits post-teardown EROFS. Verify: both commands exit 0.

## Workflow follow-up

- Archive this change via openspec-archive-change after the PR is updated.