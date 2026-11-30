# Tasks

## 1. Implement client auth method negotiation in refreshTokens

- [ ] 1.1 Import `selectClientAuthMethod` from `@modelcontextprotocol/client` in `src/mcp/authProvider.js` and verify the import resolves (run `node -e "import('@modelcontextprotocol/client').then(m => console.log(typeof m.selectClientAuthMethod))"`)
- [ ] 1.2 Refactor `refreshTokens` to build client information from `_clientInformation` (falling back to `options.clientId`/`clientSecret`), select the auth method via `selectClientAuthMethod`, and apply `client_secret_basic` (Authorization: Basic header), `client_secret_post` (body), or `none` (body client_id only) accordingly. Verify the existing `tests/unit/mcp/authProvider.test.js` refresh test still passes.

## 2. Add unit tests for both auth methods

- [ ] 2.1 Add a unit test in `tests/unit/mcp/authProvider.test.js` asserting that `client_secret_basic` sends an `Authorization: Basic` header and no `client_secret` in the body. Verify by running `node --test tests/unit/mcp/authProvider.test.js`.
- [ ] 2.2 Add a unit test asserting that `client_secret_post` sends `client_id`/`client_secret` in the body. Verify by running `node --test tests/unit/mcp/authProvider.test.js`.

## 3. Verification

- [ ] 3.1 Run `npm run test` and confirm the full suite passes.
- [ ] 3.2 Run `npm run lint` and confirm no lint errors.
