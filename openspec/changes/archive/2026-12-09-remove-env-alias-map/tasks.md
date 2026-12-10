# Tasks

## 1. Remove the alias-map layer from the loader

- [x] 1.1 Delete `ENV_ALIAS_MAP_VAR`, `readEnvAliasMap()`, `applyEnvAliasMap()`, and the `applyEnvAliasMap(resolved)` call in `loadConfig()` from `src/config/loader.js` (keeping `syncEnv()`, `_resolveEnvRecursively()`, `decodeBase64Json()`, and the reverse-map cache); verify with `grep -n "ENV_ALIAS_MAP\|readEnvAliasMap\|applyEnvAliasMap" src/config/loader.js` returning nothing

## 2. Clean up tests

- [x] 2.1 Remove the `readEnvAliasMap` and `applyEnvAliasMap` describe blocks and their imports from `tests/unit/config_loader.test.js`; verify with `grep -c "AliasMap\|ENV_ALIAS_MAP" tests/unit/config_loader.test.js` returning 0 and `node --test tests/unit/config_loader.test.js` passing
- [x] 2.2 Remove the `applyEnvAliasMap integration` describe block and its imports from `tests/integration/syncEnv.test.js`, keeping all other tests; verify with `grep -c "AliasMap\|ENV_ALIAS_MAP" tests/integration/syncEnv.test.js` returning 0 and `node --test tests/integration/syncEnv.test.js` passing

## 3. Update documentation

- [x] 3.1 Remove the `MADZ_ENV_ALIAS_MAP` table row and export example from `docs/CONFIGURATION.md`; verify with `grep -c "MADZ_ENV_ALIAS_MAP" docs/CONFIGURATION.md` returning 0 and the surrounding table/code block rendering intact

## 4. Integration verification

- [x] 4.1 Run `npm run test`, `npm run lint`, and `npm run coverage`; verify all three pass with no references to the alias map anywhere in src/, tests/, or docs/

## Workflow follow-up

- Archive this change with sync so the `env-var-alias-map` capability and the alias-map requirement in `env-config-materialization` are removed from `openspec/specs/`.