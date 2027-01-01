# Tasks

## 1. Config Schema

- [x] 1.1 Add `PiiDetectorSchema` and `PiiSchema` to `src/config/schemas/agent.js`. `PiiDetectorSchema`: `{ type: z.string().min(1), strategy: z.enum(["redact", "mask", "hash", "block"]), pattern: z.string().optional() }`. `PiiSchema`: `{ enabled: z.boolean().default(false), detectors: z.array(PiiDetectorSchema).default([]) }`. Add `pii: PiiSchema` to `AgentSchema`. Verify: `node --test tests/unit/config/schemas/agent.test.js` passes.

## 2. Middleware Registration

- [x] 2.1 In `src/agent/deepAgents.js`, import `piiMiddleware` from `langchain`. After the call-limit middleware block, build PII middlewares from `config.agent?.pii`: when `enabled` is true, iterate detectors, skip unknown types without a pattern (log warning), call `piiMiddleware(type, { strategy, detector: pattern ? new RegExp(pattern) : undefined, applyToInput: true, applyToToolResults: true, applyToOutput: false })` for each valid detector. Spread the array into the middleware list before `modelCallLimit`. Verify: `node --test tests/unit/agent/piiRedaction.test.js` passes.

## 3. Unit Tests

- [x] 3.1 Create `tests/unit/agent/piiRedaction.test.js` covering: no middleware when disabled, no middleware when absent, one middleware per valid detector, unknown type without pattern skipped with warning, custom type with pattern accepted, block strategy detector registered correctly. Verify: `node --test tests/unit/agent/piiRedaction.test.js` passes.

## 4. Lint and Verification

- [x] 4.1 Run `npm run lint` and `node --test tests/unit/agent/ tests/unit/config/schemas/`. Confirm no errors.