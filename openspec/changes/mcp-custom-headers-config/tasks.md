# Tasks

## 1. Header normalization helper

- [ ] 1.1 Add a pure header-name normalization helper (underscore-to-hyphen mapping + RFC 7230 token validation) and verify it converts `X_API_KEY` to `X-API-KEY` and rejects invalid token characters
- [ ] 1.2 Add unit tests for the normalization helper covering underscore-to-hyphen mapping, empty values, multiple headers, and invalid token rejection, and verify `npm run test` passes for the new test file

## 2. Wire normalization into the MCP adapter

- [ ] 2.1 Apply header-name normalization to the `connection.headers` record at the `MCPAdapter` construction point in `src/tools/index.js`, preserving existing hyphenated YAML headers unchanged, and verify the normalized headers flow to the adapter connection
- [ ] 2.2 Add an integration test verifying configured custom headers are sent on outbound requests, and verify `npm run test` passes for the new integration test file

## 3. Verification

- [ ] 3.1 Run `npm run test`, `npm run lint`, and `npm run coverage` and verify all pass with no regressions

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
