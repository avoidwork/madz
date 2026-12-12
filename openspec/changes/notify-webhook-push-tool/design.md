# Design

## Context

See proposal.md — Why. The constraints that shape this design:

- Tool config policy already lives server-side. `src/config/schemas/slack.js:4` states the principle: config "lives in server-side config so the model cannot change the mode or enable the tool without operator action."
- `src/config/schemas/jira.js` is the closest existing schema shape: `enabled`, `baseUrl`, a `token` documented as "Never exposed to the model," `rateLimit`, and `timeout`.
- Dynamic-key records are an established config pattern: `src/config/schemas/api.js:54` (`credentials: z.record(...)`) and `src/config/schemas/mcp.js:92` (an entire section as `z.record(z.string(), McpServerSchema)`).
- The config loader supports dynamic record keys for env materialization — `src/config/loader.js:281` describes deriving dot-paths from reverse-map pattern markers for "dynamic record keys like `vector.projects.<name>`."
- `filterUrl` (`src/sandbox/urlFilter.js:88`) returns `{ allowed, reason }` and rejects any scheme outside `http:`/`https:`. It is wired into `web/browse.js`, `web/browseHelpers.js`, `graphql/index.js`, `api/index.js`, `decision/index.js`, and `telemetry/provider.js`. The `email` and `slack` tools do not use it.
- Cron jobs execute `node index.js --message "..."` (`src/scheduler/cron.js:194`) — an orchestrator turn.
- `src/tools/git/index.js` establishes the export convention: the export is the tool name, with the implementation as a separate function.

## Goals / Non-Goals

**Goals:**

- Keep the endpoint entirely outside model context — the model names a channel, never a host.
- Keep the three providers symmetric: one `fetch` each, no SDK asymmetry.
- Fail closed on configuration: an invalid channel is unusable, not merely warned about.
- Keep the blast radius of a bad config entry to that one channel.

**Non-Goals:**

- No reconciliation with `email`/`slack` on `filterUrl` usage. Applying it here is a deliberate tightening for a tool whose sole purpose is outbound POST, not a consistency fix.
- No retry or backoff machinery.
- No abstraction layer for future providers beyond the `type` enum.

## Decisions

### Endpoints resolved from config, never from tool input

The tool schema accepts `channel` and `message` only. `notifyImpl` looks the channel up in `config.notify.channels` and POSTs to the resolved URL.

**Rationale:** a webhook URL is itself a credential — anyone holding it can post. Resolving server-side means the model cannot be coerced into POSTing to an attacker-chosen host. This is a stronger control than validating a model-supplied URL at call time, because there is no model-supplied URL to validate.

**Alternatives considered:**

- *Model supplies the URL, validated at call time* — rejected. Puts a credential-bearing endpoint in model context and leaves prompt-injection as an SSRF vector.
- *Model supplies a URL restricted by an operator allowlist* — rejected. Weaker than config resolution and adds a second gate to maintain.

### `channels` as a `z.record` of named entries

**Rationale:** named channels are the unit the model reasons about, and a record gives operator-controlled naming with no schema change per channel. Precedent exists at `api.js:54` and `mcp.js:92`; `loader.js:281` confirms dynamic keys round-trip through the reverse map.

**Alternatives considered:**

- *A fixed array of channels* — rejected. Array indices are not stable identifiers and the model would have to count.
- *One field per provider (`slackUrl`, `discordUrl`, `telegramToken`)* — rejected. Does not scale past three providers and cannot express two Slack webhooks.

### Telegram `chat_id` lives in config, not tool input

**Rationale:** keeping the destination fully server-resolved preserves the invariant that the model influences neither host nor recipient. A model-supplied `chat_id` would reintroduce exactly the exposure the design removes.

**Trade-off:** one Telegram channel per configured `chat_id`. Acceptable — a second recipient is a second named channel.

### URL validation at config load, not call time

**Rationale:** the set of URLs is fixed at config load, so validating once there is cheaper and catches mistakes before any request. It also prevents a bad entry from becoming an SSRF vector at runtime.

**Implementation note:** a rejected entry disables that channel with a logged warning. It must not throw out of config loading — a single bad channel should not take down the harness.

**Caveat:** for Telegram the bot token is embedded in the URL path, so rejection logs must not include the raw URL.

**Alternatives considered:**

- *Validate at call time* — rejected. Re-validates a constant on every call and delays discovery of a bad entry until first use.
- *Validate in the Zod schema only* — rejected. Schema validation runs on tool input, and there is no URL in tool input.

### No SDK dependencies

**Rationale:** all three targets are single POSTs to documented endpoints. The original issue proposed `@slack/webhook` (v7.x+); that package does not exist. `@slack/web-api` is already present at `package.json:88` but is for the bot API, which `notify` does not use.

**Alternatives considered:**

- *Use `@slack/web-api` for Slack* — rejected. It targets the bot API, not incoming webhooks, and would drag the `slack` tool's credential model into `notify`.
- *Add a Discord or Telegram SDK* — rejected. Neither has a meaningful advantage over one `fetch`.

### Timeout via `AbortController`, per-channel override

**Rationale:** AGENTS.md 273 forbids I/O without timeouts. `src/tools/web/index.js` is the reference pattern. A section-level default with a per-channel override matches `jira.js`'s `timeout` field.

### Registration includes `ORCHESTRATOR_TOOLS`

**Rationale:** load-bearing, not incidental. Cron jobs run as orchestrator turns (`cron.js:194`); without the entry the tool is unreachable from the path that motivated the issue.

## Risks / Trade-offs

- **Dynamic record keys may not round-trip through the loader's reverse map** → **resolved during implementation.** Verified: `buildReverseMap` registers `__record__:NOTIFY_CHANNELS` plus `__subpath__` templates for `type`, `url`, `chatId`, and `timeout`, and `NOTIFY_CHANNELS_OPS_URL` / `_TYPE` / `_CHAT_ID` / `_TIMEOUT` materialize correctly. Covered by `tests/unit/config/notifyEnv.test.js`.

- **The loader coerces numeric-looking env values, breaking string and number fields** → **found during implementation, two fixes.** `NOTIFY_CHANNELS_OPS_TIMEOUT=5000` arrived as the string `"5000"` and failed `z.number()`; `NOTIFY_CHANNELS_ALERTS_CHAT_ID=-1001234567890` arrived as a number and failed `z.string()`. Both fields now use `z.coerce` — `z.coerce.number()` for timeouts, `z.coerce.string()` for `chatId` (Telegram chat ids are large negative integers where a number risks precision loss).

- **`NOTIFY_TIMEOUT` does not materialize the section-level default** → **accepted limitation.** `timeout` is in the loader's `DROPPED_KEYS` list (`src/config/loader.js:18`), so the section-level default is not env-addressable; `NOTIFY_TIMEOUT` is silently ignored. The per-channel override works because it resolves through the record subpath template. The section default is therefore set in `config.yaml`, and the comment there says so rather than naming a non-existent env var.

- **`config.yaml` key sorting** → `sortConfigKeys` (`src/config/loader.js:643`) may reorder the new `notify:` block. Insert it in sorted position and confirm the file stays stable across a config write.
- **Module-level config caching in tests** → `_resetConfigCache` (`src/config/loader.js:668`) likely needs calling between tests. Confirm against existing tool tests rather than assuming.
- **Global `fetch` mocking can leak between tests** → restore the original in teardown; assert no-fetch on the rejection paths explicitly.
- **One Telegram `chat_id` per channel limits fan-out** → accepted. A second recipient is a second named channel; this preserves the no-destination-in-schema invariant.
- **No retry means a transient 429 loses the notification** → accepted for this change. The error is structured so the caller can decide; retry belongs in the scheduler, not the tool.

## Migration Plan

Additive only. `notify.enabled` defaults to `false`, so no existing behavior changes on upgrade and the tool is absent until an operator opts in. Rollback is a config change — set `notify.enabled` to false, or revert the commit. No data migration, no state to clean up.