# Tasks

## 1. Config schema

- [x] 1.1 Add `PiiDetectorSchema` and `PiiSchema` to `src/config/schemas/agent.js` and wire `pii` into `AgentSchema` (`enabled` default `false`; `detectors` default `[{type:"email",strategy:"redact"},{type:"credit_card",strategy:"mask"}]`; `pattern` optional string; strategy enum `redact|mask|hash|block`). Verify: `node --test tests/unit/agent/pii.test.js` schema cases pass (defaults, custom detectors, invalid strategy rejected).

## 2. Middleware builder and wiring

- [x] 2.1 Add exported `buildPiiMiddlewares(piiConfig)` to `src/agent/deepAgents.js`: returns `[]` when disabled/absent; one `piiMiddleware` per detector with `applyToInput: true`, `applyToToolResults: true`; built-in types use SDK detectors, `pattern` entries use the regex detector; unknown type without `pattern` warns and is skipped. Verify: builder unit cases in `tests/unit/agent/pii.test.js` pass (disabled → empty, built-ins → instances, unknown → warn+skip, pattern → instance).
- [x] 2.2 Spread `buildPiiMiddlewares(config.agent.pii)` into the orchestrator `middleware` array in `src/agent/deepAgents.js`, after the skills middleware and before `summarizationMiddleware`. Verify: `node --test tests/unit/deepAgents.test.js` passes unchanged (default config registers nothing).

## 3. Strategy behavior tests

- [x] 3.1 Add strategy-semantics cases to `tests/unit/agent/pii.test.js` using the SDK's `detectEmail`/`applyStrategy` exports: redact → `[REDACTED_EMAIL]`, mask, deterministic hash, block → `PIIDetectionError`, clean content unchanged, multiple matches in one message. Verify: `node --test tests/unit/agent/pii.test.js` passes.

## 4. Documentation

- [x] 4.1 Add a commented `pii:` block under `agent:` in `config.yaml` documenting `enabled`, `detectors`, the four strategies, and the custom `pattern` option (mirroring the `callLimits` commented-block style). Verify: `node -e "require('js-yaml')"`-style parse of `config.yaml` succeeds and the block is commented out.

## 5. Integration verification

- [x] 5.1 Run scoped tests (`node --test tests/unit/agent/pii.test.js tests/unit/deepAgents.test.js`), `npm run lint`, and `npm run coverage`; confirm the app starts (`timeout 10 npm start` exits without crashing). Verify: all commands exit 0.

## Workflow follow-up

- Archive this change via the openspec-archive-change workflow (sync delta specs into `openspec/specs/`).