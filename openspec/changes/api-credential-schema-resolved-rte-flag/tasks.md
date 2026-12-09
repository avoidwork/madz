# Tasks

## 1. RTE flag module

- [ ] 1.1 Create `src/config/rte.js` exporting `isRteLateInjection()` (module-level boolean, default `false`) and internal `_setRteLateInjection(value)`; no schema imports. Verify: `node -e "import('./src/config/rte.js').then(m => console.log(m.isRteLateInjection()))"` prints `false`.
- [ ] 1.2 `src/config/config.js`: `isRteLateInjection()` delegates to `rte.js`; `_setResolvedConfig()` syncs the `rte.js` value from the config it receives. Verify: `tests/unit/config/rteCopilotAuth.test.js` passes unchanged.
- [ ] 1.3 `src/config/loader.js`: call `_setRteLateInjection(resolved.rteLateInjection === true)` in `loadConfig()` after `applyEnvAliasMap`/`stripNullValues` and before `validateConfig(resolved)`. Verify: `tests/unit/config/rteLateInjection.test.js` passes.

## 2. Schema gate

- [ ] 2.1 `src/config/schemas/api.js`: replace the `process.env.RTE_LATE_INJECTION === "true"` check with `isRteLateInjection()` from `../rte.js`; update the comment. Verify: `node --test tests/unit/config/schemas/api.test.js` (after 3.1) and no circular-import warning at startup.

## 3. Tests

- [ ] 3.1 Rewrite `tests/unit/config/schemas/api.test.js`: "accepts a bearer credential without tokenEnv when the flag is set in config.yaml" (sets the resolved config, not the env var), "accepts a bearer credential without tokenEnv when the flag is set via the alias map" (`MADZ_ENV_ALIAS_MAP` + `loadConfig`), keep the rejection case; reset module state in beforeEach/afterEach. Verify: `node --test tests/unit/config/schemas/api.test.js` passes.

## 4. Verification

- [ ] 4.1 Run `npm run test` and `npm run lint`; both pass with maintained coverage. Verify: exit code 0 for both.

## Workflow follow-up

- Archive this change and push the archive via the commit-push skill.