# Tasks

## 1. Schema Definition

- [x] 1.1 Create `src/config/schemas/runContext.js` with `RunContextSchema` — a strict Zod object declaring `sessionId` (optional string), `model` (optional string), `cwd` (required string), `userId` (optional string), `featureFlags` (optional record of booleans). Include a security comment stating no secret fields should be declared.
- [x] 1.2 Export `RunContextSchema` from `src/config/schemas/index.js`.

## 2. Call-Site Validation

- [x] 2.1 In `index.js`, import `RunContextSchema` and add validation of the runtime context inside `runAgent()` before `agent.stream()` is called. Use `.parse()` so a ZodError halts the run on failure.

## 3. Unit Tests

- [x] 3.1 Create `tests/unit/config/schemas/runContext.test.js` with tests: conforming context passes, missing `cwd` fails, unknown field fails, optional fields may be absent, wrong type fails.