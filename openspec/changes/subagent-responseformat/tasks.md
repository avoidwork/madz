# Tasks

## 1. Config Schema

- [ ] 1.1 Create Zod schema for `responseFormat` in `src/config/schemas/responseFormat.js` with bounded input constraints (max string length, max array size, max nesting depth)
- [ ] 1.2 Add `responseFormat` field to the subagent definition config schema in `src/config/schemas/`
- [ ] 1.3 Add `responseFormat` example/section to `config.yaml` under subagent definitions

## 2. Validation Pipeline

- [ ] 2.1 Create `ResponseFormatValidationError` error class with structured properties (field, expected, received, code, subagent)
- [ ] 2.2 Implement `validateResponseFormat(output, schema)` function that parses raw output and validates against Zod schema
- [ ] 2.3 Integrate validation into subagent execution pipeline in `src/agent/deepAgents.js` — intercept final output when `responseFormat` is present

## 3. Tests

- [ ] 3.1 Write unit tests for the config schema validation (valid/invalid responseFormat configs)
- [ ] 3.2 Write unit tests for the validation pipeline (conforming output, non-conforming output, no responseFormat)
- [ ] 3.3 Write unit tests for the error structure (field path, expected, received, code)