# Tasks: azure-rte-late-injection-api-key

## 1. Implementation

- [x] 1.1 Relax the Azure API-key check in `src/provider/azure.js`: import `isRteLateInjection` from `../config/config.js` (matching `src/provider/openai.js:10`); when `AZURE_OPENAI_API_KEY` is unset and `isRteLateInjection()` is true, use the placeholder `"rte-late-injection"` instead of throwing; keep the existing throw message when the flag is unset. Verify: `node -e` smoke check or unit tests below pass.
- [x] 1.2 Keep endpoint and deployment-name validation untouched in `src/provider/azure.js`. Verify: existing "throws a clear error when the endpoint/deployment name is missing" tests still pass.

## 2. Tests

- [x] 2.1 Add `"uses a placeholder apiKey under RTE late injection"` to `tests/unit/provider/azure.test.js` — `_setResolvedConfig({ rteLateInjection: true })`, no env key, assert no throw and placeholder key; reset config in `finally`. Verify: `npm run test` passes.
- [x] 2.2 Add `"throws without a key when the flag is unset"` — assert the existing error message. Verify: `npm run test` passes.
- [x] 2.3 Add `"still throws without an endpoint under late injection"` — flag set, endpoint unset, assert throw naming the missing variable. Verify: `npm run test` passes.

## 3. Verification

- [x] 3.1 Run `npm run test` and `npm run lint`; both pass with no new warnings. Verify: exit code 0 for both.

## Workflow follow-up

- Archive this change after implementation and verification (handled by the pipeline).