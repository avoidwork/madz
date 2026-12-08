# Tasks

## 1. Config flag

- [ ] 1.1 Declare `rteLateInjection: z.boolean().default(false)` in `ConfigSchema` (`src/config/config.js`) and verify `RTE_LATE_INJECTION` resolves from the env var via the existing resolver
- [ ] 1.2 Add the `rteLateInjection` key to `config.yaml` and verify the config loads with the flag set and unset
- [ ] 1.3 Add unit tests for flag parsing from both `config.yaml` and the env var, and verify they pass

## 2. Provider relaxation

- [ ] 2.1 Relax the OpenAI provider throw in `createChatModel` (`src/provider/openai.js:87-93`) to use a placeholder when the flag is set and `credentials.apiKey` is absent, and verify the provider no longer throws
- [ ] 2.2 Add unit tests covering the flag-set/absent-apiKey case (no throw), the flag-unset case (still throws), and the flag-set/credential-present case (credential honored), and verify they pass

## 3. api tool credential bypass

- [ ] 3.1 Bypass `resolveCredential` in `src/tools/api/index.js` when the flag is set so it does not fail on unset env vars and no auth header is attached, and verify the request is sent bare
- [ ] 3.2 Add unit tests for `resolveCredential` returning a bare result and no `Authorization` header being attached when the flag is set, and verify they pass

## 4. Schema-level gating

- [ ] 4.1 Gate `ApiCredentialSchema` superRefine (`src/config/schemas/api.js:22-34`) so required-field checks are skipped when the flag is set, and verify a config omitting a credential validates
- [ ] 4.2 Add unit tests covering the flag-set (credential omitted accepted) and flag-unset (credential omitted rejected) cases, and verify they pass

## 5. Integration test

- [ ] 5.1 Add an integration test confirming a request is sent without an `Authorization` header when the flag is enabled, and verify it passes

## 6. Verification

- [ ] 6.1 Run `npm run test`, `npm run lint`, and `npm run coverage` and confirm no regressions and coverage is maintained

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
