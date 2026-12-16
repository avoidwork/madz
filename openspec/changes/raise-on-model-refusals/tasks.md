# Tasks

## 1. Refusal detection module

- [ ] 1.1 Create `src/provider/refusal.js` exporting a `ModelRefusalError` class (extending `Error`, with `name`, `reason`, and provider/model context fields) and a `detectRefusal(msg)` helper that recognizes `finish_reason`/`stop_reason` of `content_filter` or `refusal` and a refusal payload, returning the reason string or `undefined`. Verify `tests/unit/provider/refusal.test.js` passes.
- [ ] 1.2 Add `tests/unit/provider/refusal.test.js` covering `ModelRefusalError` being an `Error` subclass with correct fields, and `detectRefusal` for `content_filter`, `refusal`, refusal payload, and non-refusal. Verify the test passes.

## 2. Stream consumer integration

- [ ] 2.1 In `src/stream/consume.js` `drainStream`, when a non-subagent message carries a refusal finish reason, throw `ModelRefusalError` (logging the refusal at structured JSON level with no PII via the existing logger) instead of ending the turn cleanly. Verify the orchestrator-refusal stream test passes.
- [ ] 2.2 In `src/stream/consume.js` `drainStream`, for a subagent message carrying a refusal finish reason, surface the refusal as the subagent's task result (not thrown) and log it at structured JSON level with no PII. Verify the subagent-refusal stream test passes.
- [ ] 2.3 Add stream-consumer tests (in `tests/unit/stream/consume.test.js` or a new `tests/unit/stream/refusal.test.js`) verifying `consumeStream` rejects with `ModelRefusalError` on an orchestrator refusal and does not reject on a subagent refusal. Verify the tests pass.

## 3. Wiring review

- [ ] 3.1 Review `src/agent/deepAgents.js` and `index.js` `runAgent` to confirm the thrown `ModelRefusalError` propagates to the caller and subagent refusals are surfaced as results; adjust wiring only if needed. Verify the app starts and existing stream tests pass.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
