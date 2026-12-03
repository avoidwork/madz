# Tasks

## 1. Base64 JSON decoding in the config loader

- [x] 1.1 Add a base64-encoded JSON decoder to `syncEnv` and verify it decodes a `MCP_<SERVER>_HEADERS` value into a `string -> string` record
- [x] 1.2 Handle the record-field-with-no-trailing-segment case so `MCP_<SERVER>_HEADERS` sets the value directly at `mcp.<server>.headers` rather than under an empty key
- [x] 1.3 Add unit tests for base64 decoding, hyphenated header names, multiple headers, and non-base64 values, and verify `npm run test` passes for the new test cases

## 2. Verification

- [x] 2.1 Run `npm run test`, `npm run lint`, and `npm run coverage` and verify all pass with no regressions

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
