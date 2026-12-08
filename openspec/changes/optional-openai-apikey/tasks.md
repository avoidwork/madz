# Tasks

## 1. Implement optional apiKey

- [ ] 1.1 In `src/provider/openai.js` createChatModel, replace the throw branch with a `"not-needed"` placeholder when apiKey is absent for the default openai provider
- [ ] 1.2 Update the ProviderConfig JSDoc typedef to mark `credentials.apiKey` optional with a local-host note

## 2. Update tests

- [ ] 2.1 Invert the "still throws when the flag is unset and apiKey is absent" test in `tests/unit/provider/openai.test.js` to expect a model with the placeholder
- [ ] 2.2 Add test cases for empty-string apiKey and absent credentials object

## 3. Verify

- [ ] 3.1 Run `npm run test`, `npm run lint`, and `npm run coverage` and confirm everything passes