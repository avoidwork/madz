# Tasks

## 1. Token store and load-on-startup

- [ ] 1.1 Add a `tokenStorePath` option (defaulting to `memory/mcp_auth.json`) to the `LangChainOAuthClientProvider` constructor and verify the option is stored on the instance
- [ ] 1.2 Add a private `_loadTokens()` method that reads the token store file and hydrates `this._tokens`, handling missing/corrupt files gracefully, and verify it is called from the constructor
- [ ] 1.3 Add unit tests verifying a new provider instance loads persisted tokens from disk and that a missing/corrupt token file leaves tokens `undefined` without throwing

## 2. Persist on save

- [ ] 2.1 Update `saveTokens()` to write tokens to disk (mode `0o600`) after setting `this._tokens`, and verify the token file is written
- [ ] 2.2 Route the direct `this._tokens = {...}` assignments in `redirectToAuthorization()` through `saveTokens()` so both the browser and non-interactive flows persist, and verify tokens are written to disk after authorization
- [ ] 2.3 Add unit tests verifying `saveTokens()` writes to disk and that `redirectToAuthorization()` persists tokens through `saveTokens()`

## 3. Refresh-token rotation

- [ ] 3.1 Add a refresh path that uses the persisted `refresh_token` to obtain a new access token when the current one expires, and persists the rotated tokens, and verify the rotated tokens are written to disk
- [ ] 3.2 Add unit tests verifying refresh-token rotation persists the rotated tokens and that no refresh is attempted when no `refresh_token` is present

## 4. Verification

- [ ] 4.1 Run `npm run test` and verify all tests pass
- [ ] 4.2 Run `npm run coverage` and verify coverage is maintained

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
