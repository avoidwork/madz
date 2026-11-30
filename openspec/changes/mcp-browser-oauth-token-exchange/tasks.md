# Tasks

## 1. Schema

- [ ] 1.1 Add an optional `code` field to `McpToolSchema` and verify the schema accepts `action: "auth"` with a `code` via a unit test

## 2. Implementation

- [ ] 2.1 In `mcpAuthImpl`, when a `code` is supplied, invoke the SDK `auth` with `authorizationCode` to exchange it for tokens and verify the code-exchange unit test passes
- [ ] 2.2 On successful exchange, stop the callback server via `provider._stopCallbackServer()` and verify the unit test asserts the server is stopped
- [ ] 2.3 Return `status: "authenticated"` on success and `authorization-required` on a failed exchange, and verify the corresponding unit tests pass

## 3. Verification

- [ ] 3.1 Run `npm run test` and `npm run lint` and verify all tests pass with no lint errors
