# Tasks

## 1. Config Schema

- [ ] 1.1 Create `src/config/schemas/notify.js` with `NotifySchema`: `enabled` (boolean, default `false`), `channels` (`z.record` of channel entries with `type` enum `slack`|`discord`|`telegram`, `url`, optional `token` and `chatId` for Telegram, optional `timeout`), and `timeout` (positive int, default `30000`). JSDoc on the schema and each field stating the security rationale. Verify by importing the schema in a scratch script and confirming defaults resolve with `enabled === false` and `timeout === 30000`.
- [ ] 1.2 Export `NotifySchema` from `src/config/schemas/index.js` and wire it into `ConfigSchema` in `src/config/config.js` alongside `slack`. Verify `loadConfig()` returns a `notify` section with `enabled: false` by default.
- [ ] 1.3 Add a `notify:` block to `config.yaml` in sorted position, with the same comment convention as the `slack:` block (credentials from environment variables only, never stored in the file). Verify `npm run test` still passes and a config round-trip does not reorder or drop the block.
- [ ] 1.4 Add `tests/unit/config/notify.test.js` covering: defaults, rejection of an unknown `type`, and env materialization of a channel entry. Verify the env-materialization test passes; if dynamic record keys do not round-trip through the loader reverse map, record the finding in design.md and adjust the credential requirement rather than assuming it works.

## 2. URL Validation at Config Load

- [ ] 2.1 Validate each configured channel URL with `filterUrl` from `src/sandbox/urlFilter.js` at config load. A rejected entry disables only that channel with a logged warning and must not throw out of config loading. Verify with a unit test that a `file://` channel is rejected while a valid channel in the same config remains usable.
- [ ] 2.2 Ensure rejection logs never include a raw Telegram URL, because the bot token is embedded in its path. Verify with a unit test asserting the logged message omits the token.

## 3. Notify Tool

- [ ] 3.1 Create `src/tools/notify/index.js` with a Zod schema accepting only `channel` (string) and `message` (string, non-empty, length-capped). No URL, token, or chat-id field. Export as `export const notify = tool((input, options = {}) => notifyImpl(input, options), { name, description, schema })`, matching the `src/tools/git/index.js` convention — no factory. Verify by asserting the schema has exactly two keys and that `notify` is a function.
- [ ] 3.2 Implement `notifyImpl` channel resolution: look the channel up in `config.notify.channels`; an unknown name returns `{ ok: false, error }` and performs no fetch. Verify with a unit test that stubs `fetch` and asserts it was not called.
- [ ] 3.3 Implement per-provider request shapes: Slack and Discord post a JSON body carrying the message text; Telegram posts the message text and configured `chatId` to the bot's send-message endpoint. Verify with unit tests asserting the URL, method, and body for each of the three types.
- [ ] 3.4 Bound every outbound call with an `AbortController` timeout from config (per-channel override, section default), following the `src/tools/web/index.js` pattern. Verify with a unit test using a never-resolving fetch that the call aborts and returns `{ ok: false, error }`.
- [ ] 3.5 Implement the `{ ok, error }` result contract, including a structured error for HTTP 429 with no retry, and a distinct error for other 4xx/5xx. Verify with unit tests for 200, 429, and 500 responses.
- [ ] 3.6 Ensure no message content or credential is logged. Verify by asserting log output in the unit tests contains neither the message text nor a token.

## 4. Registration

- [ ] 4.1 Register `notify` in `src/tools/index.js`: import, `TOOLS` map, `TOOL_PERMISSIONS` as `["network:outbound"]`, and `TOOL_CLASSIFICATIONS`. Verify with a unit test that every entry in `TOOLS` has a matching `TOOL_PERMISSIONS` and `TOOL_CLASSIFICATIONS` key.
- [ ] 4.2 Add `notify` to `ORCHESTRATOR_TOOLS` so cron-driven orchestrator turns can reach it. Verify with a unit test asserting `"notify"` is present in `ORCHESTRATOR_TOOLS`.
- [ ] 4.3 Add a `case "notify"` in `buildToolConfig()` gated on `hasAllPerms` and `config?.notify?.enabled !== false`, following the `slack` case. Verify with unit tests covering: disabled by default (absent), enabled with permission (present), enabled without `network:outbound` (absent).

## 5. Integration Tests

- [ ] 5.1 Add `tests/integration/tools/notify.test.js` posting to a mocked endpoint for each provider type, asserting body shape and the `{ ok, error }` contract end to end. Verify all cases pass.
- [ ] 5.2 Cover edge cases in the integration suite: empty message, oversized message, HTTP 429, HTTP 5xx, and timeout expiry. Verify each returns the expected structured result and that `fetch` is restored in teardown.

## 6. Verification

- [ ] 6.1 Run `npm run test`, `npm run lint`, and `npm run coverage`. Verify all three pass with no regression against the pre-change baseline.
- [ ] 6.2 Confirm JSDoc `@param`/`@returns` on every public function and class added, per the project convention. Verify by reading each new file.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.