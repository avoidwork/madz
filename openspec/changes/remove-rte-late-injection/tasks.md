# Tasks

## 1. Remove the flag and accessor

- [ ] 1.1 Delete `rteLateInjection: z.boolean().default(false)` from `ConfigSchema` and the `isRteLateInjection()` export (with JSDoc) in `src/config/config.js`; verify with `grep -n "rteLateInjection\|isRteLateInjection" src/config/config.js` returning nothing
- [ ] 1.2 Remove the `rteLateInjection` key from `config.yaml`; verify with `grep -n "rteLateInjection" config.yaml` returning nothing

## 2. Remove the runtime guards

- [ ] 2.1 Remove the `RTE_LATE_INJECTION` short-circuit and its comment from `ApiCredentialSchema.superRefine` in `src/config/schemas/api.js`; verify credential-presence enforcement is unconditional (existing schema test rejects bearer without tokenEnv)
- [ ] 2.2 Remove the `isRteLateInjection()` placeholder-apiKey branch and unused import in `src/provider/openai.js`, keeping the local-host `"not-needed"` path; verify with `grep -n "isRteLateInjection\|rte-late-injection" src/provider/openai.js` returning nothing
- [ ] 2.3 Remove the `isRteLateInjection()` guard, RTE comment sentence, and unused import in `src/tui/app.js`; verify with `grep -n "isRteLateInjection" src/tui/app.js` returning nothing
- [ ] 2.4 Unwrap the `if (!isRteLateInjection())` block in `src/tools/api/index.js` (dedent body, keep logic identical) and remove the unused import; verify with `grep -n "isRteLateInjection" src/tools/api/index.js` returning nothing
- [ ] 2.5 Remove the RTE short-circuit (dynamic import + guard) in `getCopilotAuthPrompt()` in `index.js`; verify with `grep -n "isRteLateInjection" index.js` returning nothing

## 3. Clean up tests

- [ ] 3.1 Delete `tests/unit/config/rteLateInjection.test.js` and `tests/unit/config/rteCopilotAuth.test.js`; verify the files no longer exist
- [ ] 3.2 Rewrite `tests/unit/config/schemas/api.test.js` as a plain credential-enforcement test (bearer without tokenEnv rejected; apikey/basic requirements enforced); verify `node --test tests/unit/config/schemas/api.test.js` passes
- [ ] 3.3 Remove the RTE bypass describe block from `tests/unit/api.test.js`, keeping a credential-resolution test that asserts the Authorization header is attached; verify `node --test tests/unit/api.test.js` passes
- [ ] 3.4 Remove RTE cases and `_setResolvedConfig({ rteLateInjection: ... })` calls from `tests/unit/provider/openai.test.js`, keeping placeholder and credential-passthrough cases; verify `node --test tests/unit/provider/openai.test.js` passes
- [ ] 3.5 Remove the RTE integration describe block from `tests/integration/api.test.js`; verify `node --test tests/integration/api.test.js` passes
- [ ] 3.6 Verify no test references remain: `grep -rn "rteLateInjection\|RTE_LATE_INJECTION\|rte-late-injection" tests/` returns nothing

## 4. Full verification

- [ ] 4.1 Run `npm run test`, `npm run lint`, and `npm run coverage`; all must pass with maintained coverage
- [ ] 4.2 Verify the app starts: `timeout 10 npm start` exits without crashing

## Workflow follow-up

- Archive this change via `openspec archive remove-rte-late-injection --yes` (sync when prompted) after implementation verification.