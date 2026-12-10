# Tasks

## 1. Remove the RTE feature flag from the config schema

- [ ] 1.1 Delete `rteLateInjection` from the config schema and `isRteLateInjection()` from `src/config/config.js`; verify with `grep -n "rteLateInjection\|isRteLateInjection" src/config/config.js` returning nothing

## 2. Remove RTE guards from source modules

- [ ] 2.1 Remove the RTE guard from `src/config/schemas/api.js` (the `process.env.RTE_LATE_INJECTION === "true"` short-circuit); verify with `grep -n "RTE_LATE_INJECTION" src/config/schemas/api.js` returning nothing
- [ ] 2.2 Remove the RTE guard from `src/provider/openai.js` (the `isRteLateInjection()` placeholder apiKey branch and its import), keeping the local-host "not-needed" path; verify with `grep -n "isRteLateInjection\|RTE_LATE_INJECTION" src/provider/openai.js` returning nothing
- [ ] 2.3 Remove the RTE guard from `src/tui/app.js` (the `isRteLateInjection()` Copilot 401 skip and its import); verify with `grep -n "isRteLateInjection\|RTE_LATE_INJECTION" src/tui/app.js` returning nothing
- [ ] 2.4 Remove the RTE guard from `src/tools/api/index.js` (the `!isRteLateInjection()` credential/host-permission skip and its import); verify with `grep -n "isRteLateInjection\|RTE_LATE_INJECTION" src/tools/api/index.js` returning nothing

## 3. Clean up tests

- [ ] 3.1 Delete `tests/unit/config/rteLateInjection.test.js` and `tests/unit/config/rteCopilotAuth.test.js`; verify the files no longer exist
- [ ] 3.2 Remove RTE cases from `tests/unit/config/schemas/api.test.js`; verify with `grep -c "RTE_LATE_INJECTION\|rteLateInjection" tests/unit/config/schemas/api.test.js` returning 0 and `node --test tests/unit/config/schemas/api.test.js` passing

## 4. Integration verification

- [ ] 4.1 Run `npm run test`, `npm run lint`, and `npm run coverage`; verify all three pass with no references to RTE injection anywhere in src/ or tests/

## Workflow follow-up

- Archive this change with sync so the `rte-late-injection` capability and the RTE requirements in `config-system`, `openai-provider-credentials`, and `api-tool` are removed from `openspec/specs/`.