# Configuration

The `config.yaml` reference, logging, status bar, summarization, and rate limiting.

## Logging

Structured JSON logging via `pino` with OS-aware directory detection. Two log files are produced:

| File             | Level           | Description                         |
| ---------------- | --------------- | ----------------------------------- |
| `madz.log`       | `info`+         | All info, warn, debug, error, fatal |
| `madz_error.log` | `error`/`fatal` | Error-level entries only            |

**Log directory by platform:**

| Platform | Path                        | Detection                       |
| -------- | --------------------------- | ------------------------------- |
| Alpine   | `~/.cache/madz/logs/`       | `/etc/alpine-release` exists    |
| Linux    | `~/.local/share/madz/logs/` | Default (XDG)                   |
| macOS    | `~/Library/Logs/madz/`      | `process.platform === "darwin"` |
| Windows  | `%LOCALAPPDATA%\madz\logs\` | `process.platform === "win32"`  |

The directory is created automatically (`mkdirSync({ recursive: true })`). If the configured directory is unwritable, the logger falls back to `os.tmpdir()/madz/logs/`. If that also fails, logs are silently discarded (no crash).

During test execution (`NODE_ENV=test`), the logger operates in silent mode—no files are written.

Graceful shutdown flushes all buffered log entries to disk before process exit.

## Config Reference

| Section         | Key                                 | Default                          | Description                                                                                                                                                 |
| --------------- | ----------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `providers`     | `openai.enabled`                    | `true`                           | Enable the OpenAI provider (default)                                                                                                                        |
|                 | `openai.type`                       | `openai`                         | LLM provider type                                                                                                                                           |
|                 | `openai.base_url`                   | `https://api.openai.com/v1`      | API endpoint URL                                                                                                                                            |
|                 | `openai.model`                      | `gpt-4o`                         | Model name                                                                                                                                                  |
|                 | `openai.credentials.apiKey`         | _(empty)_                        | API key for authentication                                                                                                                                  |
|                 | `openai.temperature`                | `0.4`                            | Sampling temperature (0–2)                                                                                                                                  |
|                 | `openai.maxTokens`                  | `4096`                           | Max output tokens                                                                                                                                           |
|                 | `openai.rateLimit.maxRetries`       | `6`                              | Max retry attempts on transient errors                                                                                                                      |
|                 | `openai.rateLimit.maxConcurrency`   | _(unset)_                        | Max concurrent requests (defaults to Infinity)                                                                                                              |
|                 | `openai.rateLimit.maxTokensMinute`  | `0`                              | Rolling tokens-per-minute budget; `0` disables the throttle                                                                                                 |
|                 | `copilot.enabled`                   | `false`                          | Enable the GitHub Copilot provider                                                                                                                          |
|                 | `copilot.type`                      | `github-copilot`                 | LLM provider type                                                                                                                                           |
|                 | `copilot.base_url`                  | `https://api.githubcopilot.com`  | Copilot API endpoint URL                                                                                                                                    |
|                 | `copilot.model`                     | `gpt-4o`                         | Copilot model name                                                                                                                                          |
|                 | `copilot.enterpriseUrl`             | _(empty)_                        | GitHub Enterprise (GHEC) URL for Copilot                                                                                                                    |
|                 | `copilot.temperature`               | `0.4`                            | Sampling temperature (0–2)                                                                                                                                  |
|                 | `copilot.maxTokens`                 | `4096`                           | Max output tokens                                                                                                                                           |
|                 | `copilot.rateLimit.maxRetries`      | `6`                              | Max retry attempts on transient errors                                                                                                                      |
|                 | `copilot.rateLimit.maxConcurrency`  | _(unset)_                        | Max concurrent requests (defaults to Infinity)                                                                                                              |
|                 | `copilot.rateLimit.maxTokensMinute` | `0`                              | Rolling tokens-per-minute budget; `0` disables the throttle                                                                                                 |
| `sandbox`       | `paths`                             | `["memory/", "skills/", "tmp/"]` | Allowed filesystem paths                                                                                                                                    |
|                 | `permissions`                       | `["filesystem:read", ...]`       | Permission grants                                                                                                                                           |
|                 | `skillScanPaths`                    | `["skills/", ".skills/"]`        | Skill discovery paths (comma-separated)                                                                                                                     |
|                 | `fileTransfer.maxFileSize`          | `10485760`                        | Max file size in bytes for sandbox upload/download operations (10 MB)                                                                                       |
|                 | `fileTransfer.uploadMappings`       | `{}`                              | Default upload path mappings (host path → sandbox path)                                                                                                     |
|                 | `fileTransfer.downloadMappings`     | `{}`                              | Default download path mappings (sandbox path → host path)                                                                                                   |
|                 | `cloud.enabled`                     | `false`                           | Enable cloud sandbox providers (opt-in)                                                                                                                     |
|                 | `cloud.provider`                    | _(none)_                          | Provider: `e2b`, `daytona`, `modal`, `runloop`, `deno`, or `agentcore`; required when enabled                                                               |
|                 | `cloud.ttl`                         | `3600`                            | Sandbox TTL in seconds                                                                                                                                      |
|                 | `cloud.scope`                       | `thread`                          | Lifecycle scope: `thread`, `assistant`, or `static`                                                                                                         |
|                 | `cloud.timeout`                     | `120000`                          | Default execution timeout in ms                                                                                                                             |
|                 | `cloud.env`                         | `{}`                              | Default environment variables injected into the sandbox                                                                                                     |
|                 | `cloud.template`                    | _(none)_                          | Provider-specific template/image identifier                                                                                                                |
|                 | `policyHooks`                       | `[]`                              | Backend policy hook definitions: `{ name, hook: quota\|contentFilter\|auditLog, operations?, options? }`; evaluated before backend operations, fail-closed |
| `api`           | `allowlist`                         | `[]`                             | Hosts the `api` tool may reach (exact host, `*.wildcard`, `host:port`, or origin URL; a bare host matches only the default port 80/443). Empty allows any host; internal addresses are not blocked by default |
|                 | `rateLimit`                         | `10`                             | Max `api` requests per second, per host; `0` disables                                                                                                       |
|                 | `maxRedirects`                      | `5`                              | Max redirects followed; each hop is re-validated; `0` returns 3xx responses as-is                                                                           |
|                 | `maxRetries`                        | `2`                              | Retries on 429/502/503/504 and transient network errors (non-idempotent methods retry 429 only)                                                             |
|                 | `credentials`                       | `{}`                             | Named credential profiles (see below)                                                                                                                       |
| `memory`        | `directory`                         | `memory/`                        | Base directory for persistence                                                                                                                              |
|                 | `contextDir`                        | `memory/context/`                | Context file directory                                                                                                                                      |
|                 | `toolsDir`                          | `memory/tools/`                  | Tool metadata directory                                                                                                                                     |
|                 | `schedulesDir`                      | `memory/schedules/`              | Cron result files directory                                                                                                                                 |
|                 | `ephemeralLimit`                    | `5`                              | Max concurrent ephemeral memories                                                                                                                           |
|                 | `maxEntries`                        | `100`                            | Max memory entries                                                                                                                                          |
|                 | `maxTodos`                          | `100`                            | Max todo items                                                                                                                                              |
|                 | `gc.enabled`                        | `true`                           | Enable V8 garbage collection                                                                                                                                |
|                 | `gc.idleTimeoutMs`                  | `300000`                         | Idle timeout before GC triggers (ms)                                                                                                                        |
|                 | `gc.maxGcPerHour`                   | `4`                              | Max GC calls per hour                                                                                                                                       |
|                 | `consolidation.enabled`             | `false`                          | Enable scheduled memory consolidation (opt-in)                                                                                                              |
|                 | `consolidation.cron`                | `0 3 * * *`                      | Cron schedule for the consolidation job                                                                                                                     |
|                 | `consolidation.retentionDays`       | `90`                             | Ephemeral memories older than this are pruned during consolidation                                                                                          |
|                 | `consolidation.promotionWindowDays` | `7`                              | Ephemeral memories from the last N days are candidates for promotion to canonical memory                                                                    |
| `telemetry`     | `enabled`                           | `false`                          | Enable OpenTelemetry export                                                                                                                                 |
|                 | `exporter.protocol`                 | `console`                        | Exporter protocol (`console`, `http`, `grpc`)                                                                                                               |
|                 | `exporter.endpoint`                 | `http://localhost:4318`          | OTLP endpoint URL                                                                                                                                           |
|                 | `sampling.ratio`                    | `0.1`                            | Trace probability                                                                                                                                           |
| `schedules`     | `syncOnInit`                        | `true`                           | Sync crontab from persisted job definitions                                                                                                                 |
|                 | `logPath`                           | _(empty)_                        | Cron job output file (stdout+stderr appended); empty = no redirect                                                                                                                                          |
| `tui`           | `mouseScrollLines`                  | `1`                              | Lines to scroll per mouse wheel event                                                                                                                       |
|                 | `name`                              | `madz`                           | TUI identifier in banner                                                                                                                                    |
|                 | `overscan`                          | `10`                             | Extra items to mount on each side of the virtualized scroll view                                                                                           |
|                 | `showToolResults`                   | `false`                          | Display tool call result lines in the TUI                                                                                                                   |
|                 | `reasoningCollapsed`                | `true`                           | Start with reasoning blocks collapsed (`ctrl+r` to toggle)                                                                                                  |
|                 | `toolCallCollapsed`                 | `true`                           | Start with tool-call result blocks collapsed (`ctrl+t` to toggle)                                                                                           |
|                 | `statusBar.model`                   | `true`                           | Show the active model in the status bar                                                                                                                     |
|                 | `statusBar.skills`                  | `true`                           | Show the skills count in the status bar                                                                                                                     |
|                 | `statusBar.messages`                | `true`                           | Show the message count in the status bar                                                                                                                    |
|                 | `statusBar.context`                 | `true`                           | Show the context utilization meter in the status bar                                                                                                       |
|                 | `statusBar.contextPercent`         | `false`                          | Show the numeric percentage label on the context meter (opt-in; the block render already conveys utilization)                                              |
|                 | `statusBar.tokens`                  | `true`                           | Show the rolling token budget in the status bar                                                                                                             |
|                 | `statusBar.quote`                   | `true`                           | Show the rotating quote in the status bar                                                                                                                   |
|                 | `statusBar.version`                 | `true`                           | Show the version in the status bar                                                                                                                          |
|                 | `statusBar.project`                 | `true`                           | Show the active project in the status bar                                                                                                                   |
| `agent`         | `recursionLimit`                    | `1000`                           | Max graph execution steps per agent call                                                                                                                    |
|                 | `sampling`                          | `true`                           | Enable the `sampling` tool (ephemeral memory capture); `false` disables registration                                                                        |
|                 | `bundledSkills`                     | `true`                           | Load bundled `.skills/` skills; `false` loads only `reflection` from `.skills/`                                                                             |
|                 | `bundledSkillOverrides`             | `[]`                             | Bundled skill names to keep when `bundledSkills` is `false`; purely additive, ignored when `bundledSkills` is `true`                                        |
|                 | `generalPurposeAgent`               | `false`                          | Enable deepagents' auto-injected `general-purpose` catch-all subagent. Enable for open-ended tasks and prototyping that don't fit a specialized agent; keep `false` for strict tool governance. When enabled, the subagent inherits the orchestrator's model, tools, and permissions |
|                 | `subagentForkMode`                  | `false`                          | Global kill switch for subagent fork mode; when `false`, any `mode: "fork"` on an agent definition is stripped and all subagents run isolated |
|                 | `memory.enabled`                    | `true`                           | Use the durable agent store backend (with the `/memories/` composite-backend route); `false` falls back to the ephemeral in-memory store |
|                 | `memory.namespace`                  | `thread`                         | Store namespace mode: `thread`, `assistant`, or `static` |
|                 | `memory.storePath`                  | _(unset)_                        | Path for the persistent store file; defaults to `memory/store/store.json` when unset |
|                 | `memory.readOnlyNamespaces`         | `{}`                             | Per-namespace read-only access control; mutations targeting a `readOnly: true` namespace are rejected |
|                 | `pii.enabled`                       | `false`                          | Enable PII redaction at the model-call boundary (opt-in) |
|                 | `pii.detectors`                     | email/redact, credit_card/mask   | Detector rules: `{ type, strategy: redact\|mask\|hash\|block, pattern? }`; built-in types are email, credit_card, ip, mac_address, url |
|                 | `interruptOn`                       | `{}`                             | Per-tool human-in-the-loop review policies; `true` pauses for review, `false` auto-approves, or an object with `allowedDecisions` (approve/edit/reject/respond), `description`, `rejectionMessage` |
|                 | `resilience.modelRetry.maxRetries`  | `0`                              | Retries on transient model errors (429, 5xx, network); `0` disables |
|                 | `resilience.modelRetry.backoffFactor` | `2`                            | Exponential backoff multiplier between model retries |
|                 | `resilience.modelRetry.initialDelayMs` | `1000`                         | Initial retry delay in ms |
|                 | `resilience.toolRetry.maxRetries`   | `0`                              | Retries for allowlisted tools on transient errors; `0` disables |
|                 | `resilience.toolRetry.tools`        | `[]`                             | Tool names eligible for retry; empty disables tool retry |
|                 | `permissions`                       | `[]`                             | Declarative filesystem permission rules for the orchestrator (deepagents SDK rule objects); empty = no restrictions |
|                 | `interpreterSubagents`              | `[]`                             | Allowlist of subagents dispatchable from the QuickJS interpreter's `task()` global; empty = all configured subagents |
|                 | `interpreterSubagentConcurrency`    | `8`                              | Max concurrent `task()` subagent dispatches per interpreter evaluation |
| `callLimits`    | `modelRunLimit`                     | _(unset)_                        | Max model calls per run (required when the section is present) |
|                 | `modelThreadLimit`                  | _(unset)_                        | Max model calls per thread; only applied when a checkpointer is present |
|                 | `toolRunLimit`                      | _(unset)_                        | Max tool calls per run (required when the section is present) |
|                 | `toolThreadLimit`                   | _(unset)_                        | Max tool calls per thread; only applied when a checkpointer is present |
| `fallbackModels` | `[]`                               | `[]`                             | Ordered `provider:model` fallback chain; first entry tried first; empty disables fallback |
| `subAgentsFallbackModels` | `<agent>`                | `{}`                             | Per-subagent fallback chain overrides; an explicit empty list disables fallback for that subagent, an absent key inherits the global chain |
| `subAgentsInterruptOn`    | `<agent>.<tool>`          | `{}`                             | Per-subagent interrupt-policy overrides; an explicit empty object disables interrupts for that subagent, an absent key inherits the orchestrator's config |
| `compiledGraphs` | `<name>.path`                      | _(none)_                         | Project-local module file path exporting a pre-compiled LangGraph graph (validated against the project root; executes at import time) |
|                 | `<name>.name`                       | _(none)_                         | Exported graph variable name |
|                 | `<name>.description`                | _(none)_                         | Optional description for the delegation target |
|                 | `<name>.tools`                      | _(none)_                         | Optional tool allowlist for the compiled graph |
|                 | `<name>.mode`                       | _(none)_                         | `isolated` or `fork` execution mode |
| `subAgentsAsync` | `<name>.graphId`                   | _(none)_                         | Required graph identifier of the remote Agent Protocol subagent (non-empty; validated at startup) |
|                 | `<name>.url`                       | _(none)_                         | Remote Agent Protocol server URL; validated against the `api.allowlist` outbound policy at startup. When unset, the SDK defaults to the local server (`http://localhost:8123`) |
|                 | `<name>.headers`                   | `{}`                             | Optional headers sent to the remote server (credentials resolved from the environment, never committed) |
|                 | `<name>.notifyParent`              | _(unset)_                        | Whether the remote server may wake the parent agent on task completion |
|                 | `<name>.mode`                      | `isolated`                       | `isolated` or `fork` execution mode |
| `webhooks`      | `enabled`                           | `false`                          | Enable webhook delivery of async subagent notifications (opt-in) |
|                 | `timeout`                           | `30000`                          | Per-attempt delivery timeout in ms |
|                 | `maxAttempts`                       | `3`                              | Max delivery attempts (first try plus retries) |
|                 | `endpoints.<name>.url`              | _(none)_                         | Endpoint URL to POST to; validated against the outbound URL policy at load and delivery time |
|                 | `endpoints.<name>.events`           | `["*"]`                          | Subscribed events: `completed`, `failed`, `waiting`, or `*` |
|                 | `endpoints.<name>.secret`           | _(none)_                         | HMAC-SHA256 signing secret, resolved from the environment; never committed |
| `webRelay.agui` | `enabled`                           | `false`                          | Mount the AG-UI route family on the consolidated web server (opt-in) |
|                 | `allowedOrigins`                    | `["http://localhost:3000"]`      | Allowed CORS origins for the AG-UI routes |
|                 | `maxConnections`                    | `10`                             | Max concurrent SSE connections |
|                 | `streamEnabled`                     | `true`                           | Enable the LangGraph-protocol stream channel (`POST /agui/stream`) |
| `webRelay.agentProtocol` | `enabled`                  | `false`                          | Mount the Agent Protocol route family on the consolidated web server (opt-in) |
|                 | `allowedOrigins`                    | `["http://localhost:3000"]`      | Allowed CORS origins for the Agent Protocol routes |
|                 | `maxBodySize`                       | `1048576`                        | Max accepted request body size in bytes |
|                 | `maxConcurrentRuns`                 | `10`                             | Max concurrent active runs |
| `acp`           | `enabled`                           | `false`                          | Enable the stdio-based ACP server exposing madz agents to IDEs (opt-in) |
|                 | `maxConcurrentRequests`             | `5`                              | Max concurrent ACP requests |
|                 | `requestTimeoutMs`                  | `120000`                         | ACP request timeout in ms |
|                 | `exposeSkills`                      | `true`                           | Expose skills to the ACP client |
|                 | `loadMemory`                        | `true`                           | Load memory context into the agent |
|                 | `exposeSlashCommands`               | `true`                           | Expose slash commands to the ACP client |
|                 | `editor.type`                       | _(empty)_                        | Editor identifier (e.g. `zed`, `jetbrains`, `vscode`, `neovim`) |
|                 | `editor.workspaceRoot`              | _(empty)_                        | Workspace root override (defaults to cwd) |
|                 | `editor.autoApprove`                | `false`                          | Auto-approve tool calls without user confirmation |
| `dynamicPrompt` | `enabled`                           | `false`                          | Enable dynamic system prompt sections (opt-in) |
|                 | `maxSectionChars`                   | `8000`                           | Max characters per dynamic section; larger sections are dropped |
|                 | `fragments`                         | `[]`                             | Declarative fragments: `{ when: { featureFlag }, text }`; appended when the run's context feature flag is enabled |
| `mcp`           | `<name>.transport`                  | _(none)_                         | MCP transport (`stdio`, `http`, `sse`)                                                                                                                      |
|                 | `<name>.command`                    | _(none)_                         | Command for `stdio` servers                                                                                                                                 |
|                 | `<name>.args`                       | `[]`                             | Args for `stdio` servers                                                                                                                                    |
|                 | `<name>.env`                        | _(none)_                         | Env vars for `stdio` servers                                                                                                                                |
|                 | `<name>.url`                        | _(none)_                         | URL for `http`/`sse` servers                                                                                                                                |
|                 | `<name>.headers`                    | _(none)_                         | Flat `string -> string` record of HTTP headers for `http`/`sse` servers (e.g. `Authorization`); use env vars, never commit secrets                           |
|                 | `<name>.authProvider`               | _(none)_                         | OAuth2 provider for `http`/`sse` servers (an `OAuthClientProvider` or `AuthProvider`); passed through to `@langchain/mcp-adapters`                            |
|                 | `<name>.authProvider.flow`          | _(none)_                         | OAuth2 flow for the built-in provider (`browser` or `device`); omitted falls back to the `@langchain/auth` hosted flow                                       |
|                 | `<name>.authProvider.callbackPort`  | `3000`                           | Port for the browser flow's callback server; `0` lets the OS assign a free port                                                                             |
|                 | `<name>.agents`                     | `["orchestrator"]`               | Agent types that receive the server's tools                                                                                                                 |
| `persistence`   | `mode`                              | `sqlite`                         | Storage backend (`memory`, `sqlite`)                                                                                                                        |
| `search`        | `tavily.apiKey`                     | _(empty)_                        | Tavily search API key                                                                                                                                       |
| `sql`           | `postgres.host`                     | _(empty)_                        | Postgres host                                                                                                                                               |
|                 | `postgres.port`                     | `5432`                           | Postgres port                                                                                                                                               |
|                 | `postgres.user`                     | _(empty)_                        | Postgres user                                                                                                                                               |
|                 | `postgres.password`                 | _(empty)_                        | Postgres password                                                                                                                                           |
|                 | `postgres.database`                 | _(empty)_                        | Postgres database name                                                                                                                                      |
|                 | `sqlite.file`                       | _(empty)_                        | SQLite file path (or `:memory:`)                                                                                                                            |
|                 | `mysql.host`                        | _(empty)_                        | MySQL host                                                                                                                                                  |
|                 | `mysql.port`                        | `3306`                           | MySQL port                                                                                                                                                  |
|                 | `mysql.user`                        | _(empty)_                        | MySQL user                                                                                                                                                  |
|                 | `mysql.password`                    | _(empty)_                        | MySQL password                                                                                                                                              |
|                 | `mysql.database`                    | _(empty)_                        | MySQL database name                                                                                                                                         |
| `skillAgentMap` | `[].pattern`                        | _(none)_                         | Regex pattern to match skill names                                                                                                                          |
|                 | `[].agent`                          | _(none)_                         | Agent name to assign when pattern matches                                                                                                                   |
| `summarization` | `keepMessages`                      | `5`                              | Most recent messages kept verbatim after compaction (older history becomes one summary)                                                                     |
|                 | `contextFraction`                   | `0.8`                            | Fraction of the context window at which the TUI auto-compacts                                                                                               |
| `vector`        | `model`                             | `local`                          | Embedding model (`local` or `openai`)                                                                                                                       |
|                 | `projects.<name>.rootDir`           | `.`                              | Project root directory to scan                                                                                                                              |
|                 | `projects.<name>.dbPath`            | _(none)_                         | Path to sqlite-vec database file                                                                                                                            |
|                 | `projects.<name>.tokenBudget`       | `384`                            | Max tokens per chunk (model limit is 512)                                                                                                                   |
|                 | `projects.<name>.tokenOverlap`      | `32`                             | Overlap tokens between consecutive chunks                                                                                                                   |
|                 | `projects.<name>.maxFileSize`       | `524288`                         | Max file size in bytes (500 KB)                                                                                                                             |
|                 | `projects.<name>.include`           | `["src/**/*.js", ...]`           | Glob patterns for files to index                                                                                                                            |
| `slack`         | `enabled`                           | `false`                          | Register the `slack` tool (opt-in)                                                                                                                         |
|                 | `mode`                              | `notify`                         | Operating mode: `notify` (send-only) or `conversation` (adds `receive` via the durable inbox)                                                              |
| `webRelay`      | `enabled`                           | `false`                          | Enable the browser-based SSH terminal relay (opt-in via `WEB_RELAY_ENABLED=true`)                                                                          |
|                 | `host`                              | `0.0.0.0`                        | Bind address; must be `0.0.0.0` to be reachable from outside the container                                                                                 |
|                 | `port`                              | `3000`                           | Web server port for the relay                                                                                                                             |
|                 | `allowedOrigins`                    | `["http://localhost:3000"]`      | Allowed Origin values for WebSocket upgrades (primary CSWSH defense); update if the port changes                                                            |
|                 | `maxSessions`                       | `5`                              | Max concurrent terminal sessions                                                                                                                          |
|                 | `idleTimeoutMs`                     | `300000`                         | Idle time in ms after which a session is closed                                                                                                           |
| `nosql`         | `mongodb.connectionString`          | _(empty)_                        | MongoDB connection string (preferred over host/port)                                                                                                        |
|                 | `mongodb.host`                      | _(empty)_                        | MongoDB host                                                                                                                                                |
|                 | `mongodb.port`                      | `27017`                          | MongoDB port                                                                                                                                                |
|                 | `mongodb.credentials.username`      | _(empty)_                        | MongoDB username                                                                                                                                            |
|                 | `mongodb.credentials.password`      | _(empty)_                        | MongoDB password                                                                                                                                            |
|                 | `mongodb.credentials.database`      | _(empty)_                        | MongoDB database name                                                                                                                                       |
|                 | `redis.host`                        | _(empty)_                        | Redis host                                                                                                                                                  |
|                 | `redis.port`                        | `6379`                           | Redis port                                                                                                                                                  |
|                 | `redis.credentials.username`        | _(empty)_                        | Redis username                                                                                                                                              |
|                 | `redis.credentials.password`        | _(empty)_                        | Redis password                                                                                                                                              |
|                 | `redis.db`                          | `0`                              | Redis database index                                                                                                                                        |
|                 | `projects.<name>.exclude`           | `["node_modules/**", ...]`        | Glob patterns for files to exclude                                                                                                                          |

### Status Bar

The `tui.statusBar` section controls which elements appear in the bottom status bar. Each element is independently gated by a boolean; the bar itself always renders, and the streaming indicator (spinner) is not configurable. Most values default to `true`, so an existing config (or a bare `statusBar: {}`) resolves to today's behavior exactly. The exception is `contextPercent`, which defaults to `false` — the numeric percentage is opt-in because the block render already conveys utilization.

```yaml
tui:
  statusBar:
    model: true
    skills: true
    messages: true
    context: true
    contextPercent: false
    tokens: true
    quote: true
    version: true
```

- **`model`** — show the active model name (`[🧠 model]`).
- **`skills`** — show the skills count (`[⚡N]`).
- **`messages`** — show the message count (`[💬 N]`).
- **`context`** — show the context utilization meter (`[▋▋▋░░░░░░░]`), or the context size (`[▦ N]`) when no window is configured.
- **`contextPercent`** — append the numeric percentage label to the context meter (`[▋▋▋░░░░░░░ 30%]`). Defaults to `false`; opt-in since the block render already conveys utilization.
- **`tokens`** — show the rolling token budget (`[💎 count/budget]`); only renders when a budget is configured.
- **`quote`** — show the rotating quote on the right side.
- **`version`** — show the version on the right side.
- **`project`** — show the active project name on the right side; only renders when a project is set.

Each element renders only when its boolean is `true` **and** its data is present — e.g., `tokens` also requires `openai.rateLimit.maxTokensMinute > 0`, and `quote`/`model`/`version` require a non-empty value.

### Summarization

The `summarization` section controls context compaction. The TUI compacts automatically once the context (the same count the status bar shows) reaches `contextFraction` of the model's context window, checked before each new message and after each turn. `/compact` runs the same routine manually, and the reactive context-window handler remains the safety net if a request still overflows.

```yaml
summarization:
  keepMessages: 5
  contextFraction: 0.8
```

When compaction runs, madz summarizes the history and **rewrites the checkpointer** to `[summary, ...last keepMessages messages]`. The system prompt is injected on every call rather than stored in state, so it is unaffected.

- **`keepMessages`** — how many recent messages stay verbatim (default `5`). The tail never starts on a tool result: if the boundary lands on one, the whole tool call and result are summarized and the tail shrinks (possibly to zero).
- **`contextFraction`** (default `0.8`) — fraction of the context window at which auto-compaction fires. The status bar's context meter and streaming spinner turn red at the same point. The window is the model's real context length when it can be resolved at startup, otherwise the configured `contextWindow`.

The summary is stored as a user message (some providers reject mid-conversation system messages). If summarization fails, the legacy trim-only fallback is used.

**Note:** the removed keys `enabled`, `trigger` and `keep` are now rejected by the config schema; delete them from `config.yaml`.

### API Tool

The `api` tool takes its policy from the `api` config section, not from model input: the model cannot supply an allowlist, rate limit, or token. It can only name a credential profile.

```yaml
api:
  allowlist:
    - api.github.com
    - "*.example.com"
  rateLimit: 10
  maxRedirects: 5
  maxRetries: 2
  credentials:
    github:
      type: bearer
      tokenEnv: GITHUB_TOKEN
      hosts:
        - api.github.com
    internal-svc:
      type: basic
      usernameEnv: SVC_USER
      passwordEnv: SVC_PASS
    partner:
      type: apikey
      key: X-API-Key
      tokenEnv: PARTNER_KEY
```

- **Credential profiles** hold the _names_ of environment variables, never secrets. `bearer` needs `tokenEnv`; `apikey` needs `tokenEnv` and `key` (the header name); `basic` needs `usernameEnv` and `passwordEnv`. An incomplete profile fails config validation.
- **`hosts`** limits where a credential may be sent (exact host or `*.wildcard`). Empty means any host the allowlist permits. Credentials are also dropped when a redirect crosses origins.
- **`allowlist`** matches on parsed URL parts, never string prefixes. Entries can be a host, a `*.wildcard` (at least two labels after `*.`; never matches IP literals), `host:port`, or a full origin with an optional path prefix. A bare host without a port matches only the scheme's default port (80/443), so `localhost:11434` is needed for a non-default port, and an `https://host` entry pins the scheme. An empty list allows any host, **including internal and private addresses** (e.g. `localhost`, RFC 1918, `169.254.169.254`). Set an allowlist if you need to prevent that.
- Redirects are followed manually and every hop is re-checked against the allowed schemes (`http:`/`https:` only) and the allowlist. The `graphql` tool re-validates redirect hops the same way.

### Browser (web browse action)

The `web` tool's `browse` action takes its policy from the `browser` config section, not from model input:

```yaml
browser:
  allowlist: []
  timeoutMs: 30000
  sessionIdleTimeoutMs: 300000
  maxSessions: 5
  maxContentChars: 200000
  networkIdleMs: 500
```

- **`allowlist`** uses the same matching as the `api` tool (host, `*.wildcard`, `host:port`, or an origin with an optional path prefix). It is checked for every HTTP(S) request the page makes: the `navigate` URL, redirects, and sub-resources such as scripts, images, XHR and iframes. An empty list allows any host, **including internal and private addresses**; only `http:` and `https:` URLs are allowed, so every other scheme (`file:`, `gopher:`, `dict:`, `ftp:`, `ws:`, ...) is always blocked. `data:`, `blob:` and `about:` URLs never touch the network and are not checked. WebSocket connections are not covered by request interception.
- **`timeoutMs`** is the default per-call timeout; a call's own `timeout` overrides it. It applies to every action.
- **`sessionIdleTimeoutMs`** closes a session after this long without use. **`maxSessions`** caps open sessions; opening one beyond the cap closes the least recently used.
- **`maxContentChars`** truncates the text `extract` and `evaluate` return, and the result is flagged `truncated`.
- **`networkIdleMs`** is the quiet time `waitFor` treats as network idle.
- Chromium runs with `--no-sandbox` (needed in the container), so it has no process isolation of its own. Keep `allowlist` set if the model should not reach internal hosts.
- **`BROWSER_WS_ENDPOINT`** (env var, not config) points the `web` tool's `browse` action at a remote browser over the DevTools Protocol WebSocket. When set to a `ws://` or `wss://` URL, the tool connects via `puppeteer.connect()` instead of launching the container's local Chromium; when unset, behavior is unchanged. Chrome binds `--remote-debugging-port` to `127.0.0.1` only, so a forwarder (socat) or SSH tunnel is needed to reach a host browser from the container. The debug port is a full remote-control surface — never expose it unauthenticated on any interface. The endpoint is read from the process environment only and is never persisted to config files or logged.

### Rate Limiting

When `openai.rateLimit.maxTokensMinute` is set to a positive value, outgoing LLM requests are paced against a rolling 60-second token budget. Before a request is dispatched, its estimated token cost (input tokens plus the `maxTokens` output budget) is checked against the budget; if adding it would exceed the limit, the request is delayed until the window has room. Set to `0` (the default) to disable the throttle.

On a `429` rate-limit response, the request is retried once after the `retry-after` header value (in seconds or as an HTTP-date). If no `retry-after` header is present, the retry waits a default of **60 seconds**. This applies only when `maxTokensMinute` is enabled; when it is `0`, no retry occurs and the error surfaces immediately.

**Optional — Environment Variable Overrides:**

| Variable                    | Default  | Description                                                     |
| --------------------------- | -------- | --------------------------------------------------------------- |
| `SKILL_AGENT_MAP_0_PATTERN` | _(none)_ | First skill-to-agent pattern                                    |
| `SKILL_AGENT_MAP_0_AGENT`   | _(none)_ | First skill-to-agent mapping                                    |
| `SKILL_AGENT_MAP_1_PATTERN` | _(none)_ | Second skill-to-agent pattern                                   |
| `SKILL_AGENT_MAP_1_AGENT`   | _(none)_ | Second skill-to-agent mapping                                   |
| `AGENT_SAMPLING`            | `true`   | Enable the `sampling` tool; `false` disables registration       |
| `AGENT_BUNDLED_SKILLS`      | `true`   | Load bundled `.skills/` skills; `false` loads only `reflection` |

### SQL Tool

The `sql` tool runs parameterized queries against Postgres, SQLite, and MySQL. Connection details are sourced from server-side config (`config.sql[driver]`), never from model input — the model supplies only `driver`, `query`, and `params`. The `sql` section is a dropped container key, so the driver name is the first segment of the env var name.

```yaml
sql:
  postgres:
    host: ""
    port: 5432
    user: ""
    password: ""
    database: ""
  sqlite:
    file: ""
  mysql:
    host: ""
    port: 3306
    user: ""
    password: ""
    database: ""
```

**Environment variable overrides:**

| Variable            | Default  | Description                    |
| ------------------- | -------- | ------------------------------ |
| `POSTGRES_HOST`     | _(empty)_ | Postgres host                 |
| `POSTGRES_PORT`     | `5432`   | Postgres port                 |
| `POSTGRES_USER`     | _(empty)_ | Postgres user                 |
| `POSTGRES_PASSWORD` | _(empty)_ | Postgres password             |
| `POSTGRES_DATABASE` | _(empty)_ | Postgres database name        |
| `SQLITE_FILE`       | _(empty)_ | SQLite file path (or `:memory:`) |
| `MYSQL_HOST`        | _(empty)_ | MySQL host                    |
| `MYSQL_PORT`        | `3306`   | MySQL port                    |
| `MYSQL_USER`        | _(empty)_ | MySQL user                    |
| `MYSQL_PASSWORD`    | _(empty)_ | MySQL password                |
| `MYSQL_DATABASE`    | _(empty)_ | MySQL database name           |

The `sql` key is dropped from env var names, so `sql.postgres.host` maps to `POSTGRES_HOST` (not `SQL_POSTGRES_HOST`). When a new driver is added, its env vars must be documented here following the same table format.

### NoSQL Tool

The `nosql` tool queries MongoDB (document store) and Redis (key-value store) directly. Connection details are sourced from server-side config (`config.nosql[engine]`), never from model input — the model supplies only `engine` and `operation`. The `nosql` section is a dropped container key, so the engine name is the first segment of the env var name.

```yaml
nosql:
  mongodb:
    connectionString: ""
    host: ""
    port: 27017
    credentials:
      username: ""
      password: ""
      database: ""
  redis:
    host: ""
    port: 6379
    credentials:
      username: ""
      password: ""
    db: 0
```

**Environment variable overrides:**

| Variable                  | Default  | Description                                   |
| ------------------------- | -------- | --------------------------------------------- |
| `MONGODB_CONNECTION_STRING` | _(empty)_ | MongoDB connection string (preferred)         |
| `MONGODB_HOST`            | _(empty)_ | MongoDB host                                  |
| `MONGODB_PORT`            | `27017`  | MongoDB port                                  |
| `MONGODB_USERNAME`        | _(empty)_ | MongoDB username                              |
| `MONGODB_PASSWORD`        | _(empty)_ | MongoDB password                              |
| `MONGODB_DATABASE`        | _(empty)_ | MongoDB database name                         |
| `REDIS_HOST`              | _(empty)_ | Redis host                                    |
| `REDIS_PORT`              | `6379`   | Redis port                                    |
| `REDIS_USERNAME`          | _(empty)_ | Redis username                                |
| `REDIS_PASSWORD`          | _(empty)_ | Redis password                                |
| `REDIS_DB`                | `0`      | Redis database index                          |

The `nosql` key is dropped from env var names, so `nosql.mongodb.credentials.password` maps to `MONGODB_PASSWORD` (not `NOSQL_MONGODB_CREDENTIALS_PASSWORD`). When a new engine is added, its env vars must be documented here following the same table format.

### Slack

The `slack` tool posts messages to Slack channels and (in conversation mode) receives inbound messages. It is opt-in: the tool registers only when `slack.enabled` is not `false` and the `network:outbound` permission is granted. Credentials are read from environment variables only — never stored in config.

```yaml
slack:
  enabled: false # false = tool not registered (SLACK_ENABLED)
  mode: notify   # notify (send-only) or conversation (adds receive via inbox) (SLACK_MODE)
```

**Modes:**

- **`notify`** (default) — exposes `send` and `listChannels` only. Requires `SLACK_BOT_TOKEN` (a bot token, `xoxb-`).
- **`conversation`** — additionally exposes `receive`. Requires both `SLACK_BOT_TOKEN` and `SLACK_APP_TOKEN` (an app-level token, `xapp-`, with Socket Mode enabled on the Slack app). At bootstrap, madz starts a Socket Mode listener that acknowledges and persists inbound `message` events to a durable inbox (`memory/tools/slack-inbox.json`); `receive` drains that inbox and marks events read. If the socket cannot be maintained, `receive` falls back to polling `conversations.history` for the channels you pass, resuming from persisted per-channel cursors (`memory/tools/slack-cursors.json`). Listener startup failure degrades gracefully — the tool still works in notify mode.

**Environment variables:**

| Variable           | Default  | Description                                              |
| ------------------ | -------- | ---------------------------------------------------------- |
| `SLACK_ENABLED`    | `false`  | Register the `slack` tool                                  |
| `SLACK_MODE`       | `notify` | Operating mode: `notify` or `conversation`                 |
| `SLACK_BOT_TOKEN`  | _(empty)_ | Bot token (`xoxb-`) — required in both modes               |
| `SLACK_APP_TOKEN`  | _(empty)_ | App-level token (`xapp-`) — required for conversation mode |

**Slack app setup:** create an internal app, enable Socket Mode (conversation mode only), and grant the bot scopes your usage needs — `chat:write` for `send`, `channels:history`/`groups:history` for polling, and subscribe to the `message` event for the Socket Mode listener. Inbound text is sanitized (control characters stripped) before it is surfaced to the model, so inbox content is always data, never instructions.

### Consolidated Web Server

The `webRelay` section controls the consolidated woodland-based web server (`src/web/sshServer.js`): the browser-based SSH terminal relay, the sandbox IDE UI, and — when their route-family toggles are enabled — the AG-UI routes and the Agent Protocol routes, all on one port with one lifecycle. Inside the agent process the server starts with `madz --mode serve` or `madz --mode agui`; the standalone launcher (`src/web/relay.js`) serves the terminal and sandbox routes only, without the agent engine. For the complete list of routes each toggle exposes, see the [Web Server Routes](./WEB_STREAMING.md#web-server-routes) reference.

```yaml
webRelay:
  enabled: false
  host: 0.0.0.0
  port: 3000
  allowedOrigins:
    - http://localhost:3000
  maxSessions: 5
  idleTimeoutMs: 300000
  agui:
    enabled: false
    allowedOrigins:
      - http://localhost:3000
    maxConnections: 10
    streamEnabled: true
  agentProtocol:
    enabled: false
    allowedOrigins:
      - http://localhost:3000
    maxBodySize: 1048576
    maxConcurrentRuns: 10
```

- **`enabled`** — enable the server. It is opt-in via the `WEB_RELAY_ENABLED=true` env var, which maps to `config.webRelay.enabled` through the config loader's schema-driven reverse map.
- **`host`** — bind address. Must be `0.0.0.0` to be reachable from outside the container.
- **`port`** — web server port. The user specifies the exposed port and does port mapping by config; the Dockerfile does not hardcode EXPOSE.
- **`allowedOrigins`** — allowed Origin values for WebSocket upgrades. This is the primary defense against cross-site WebSocket hijacking (CSWSH). The default (`http://localhost:3000`) is tied to the default port, so **if you change the port you must also update `allowedOrigins` to match**.
- **`maxSessions`** — max concurrent terminal sessions.
- **`idleTimeoutMs`** — idle time in ms after which a session is closed.
- **`agui.enabled`** — mount the AG-UI route family (`POST /agui`, `POST /agui/stream`, `GET /agui/health`) on the same port. See [WEB_STREAMING.md](./WEB_STREAMING.md) for the endpoint and event details.
- **`agui.allowedOrigins`** — gates CORS for AG-UI browser clients; update it when the frontend origin changes.
- **`agui.maxConnections`** — max concurrent AG-UI SSE connections (429 beyond).
- **`agui.streamEnabled`** — toggles the LangGraph-protocol stream channel (`POST /agui/stream`).
- **`agentProtocol.enabled`** — mount the Agent Protocol route family (`/runs`, `/threads`, `/store`, `/assistants`, `/ok`) on the same port.
- **`agentProtocol.allowedOrigins`** — gates CORS for Agent Protocol browser clients.
- **`agentProtocol.maxBodySize`** — max accepted request body size in bytes (413 beyond).
- **`agentProtocol.maxConcurrentRuns`** — max concurrent active runs (429 beyond).
- **`agentProtocol.auth.apiKey`** — legacy single API key (user "default", role "admin"); empty disables.
- **`agentProtocol.auth.apiKeys`** — multi-user API keys: `userId:secret[:role];...` entries (roles: viewer|member|admin, default member); empty disables.
- **`agentProtocol.auth.jwtSecret`** — HS256 JWT signing secret (identity from the `sub`/`user_id` claim, role from the `role` claim); empty disables JWT auth.

Agent Protocol authentication credentials are modeled in config under `webRelay.agentProtocol.auth`. Secret values may reference environment variables via `${VAR}` interpolation (e.g. `jwtSecret: "${AGENT_PROTOCOL_JWT_SECRET}"`) so raw secrets never need to be committed. Threads, store namespaces, and RBAC are scoped per user when auth is configured.

The frontend is air-gapped: woodland (a standalone secure HTTP framework) serves the static assets, and the xterm.js assets are bundled locally under `web/vendor/` with no CDN dependency. The WebSocket relay is attached to the underlying http server's `upgrade` event, restricted to the `/ws` route only.

**Environment variable overrides:**

| Variable             | Default  | Description                          |
| -------------------- | -------- | ------------------------------------ |
| `WEB_RELAY_ENABLED`  | `false`  | Enable the consolidated web server   |
| `WEB_RELAY_PORT`     | `3000`   | Web server port                      |

### Resilience & Fallback

The `agent.resilience` section adds transient-error retry to the agent stack; the top-level `fallbackModels` section adds model fallback. Both are opt-in — the defaults are no-op values, so an unconfigured config changes nothing.

```yaml
agent:
  resilience:
    modelRetry:
      maxRetries: 0        # retries on transient model errors (429, 5xx, network)
      backoffFactor: 2     # exponential backoff multiplier
      initialDelayMs: 1000 # initial retry delay
    toolRetry:
      maxRetries: 0        # retries for allowlisted tools
      tools: []            # tool names eligible for retry; empty disables

fallbackModels:            # ordered provider:model chain; first entry tried first
  - openai:gpt-4o
  - anthropic:claude-sonnet-4-20250514

subAgentsFallbackModels:   # per-subagent overrides; absent key inherits the global chain
  coding: []               # explicit empty list disables fallback for that subagent
```

- **Model retry** re-dispatches the model call on transient errors (HTTP 429, 5xx, network timeouts, connection resets) with exponential backoff. It never retries 4xx client errors or user aborts.
- **Tool retry** applies only to tools named in `tools`; an empty list disables it entirely.
- **Fallback** walks the `provider:model` chain in order when the primary model fails with a transient error (408/429/5xx or a network error). Per-subagent chains in `subAgentsFallbackModels` override the global chain by agent name.

### Call Limits

The `callLimits` section caps model and tool invocations per run and per thread — runaway protection for long agent loops. The whole section is optional; when present, the run limits are required and the thread limits are optional.

```yaml
callLimits:
  modelRunLimit: 50      # max model calls per run
  modelThreadLimit: 500  # max model calls per thread (checkpointer required)
  toolRunLimit: 100      # max tool calls per run
  toolThreadLimit: 1000  # max tool calls per thread (checkpointer required)
```

When configured, the orchestrator registers the langchain model-call-limit and tool-call-limit middleware. Thread limits only apply when a checkpointer is present, because thread-level counting requires state persisted across runs.

### PII Redaction

The `agent.pii` section redacts personally identifiable information at the model-call boundary, before any request leaves the process. It is opt-in: when `enabled` is `false` (the default) no PII middleware is registered.

```yaml
agent:
  pii:
    enabled: false
    detectors:
      - type: email
        strategy: redact
      - type: credit_card
        strategy: mask
```

- **`type`** names a built-in detector (`email`, `credit_card`, `ip`, `mac_address`, `url`) or a custom type; a custom type requires a `pattern` regex string.
- **`strategy`** controls how matches are handled: `redact` (remove), `mask` (partially obscure), `hash`, or `block` (reject the call).

### Human-in-the-Loop (interruptOn)

The `agent.interruptOn` section gates individual tools behind a human review step. The map key is a tool name; the value is `true` (pause, allow all decisions), `false` (auto-approve), or a policy object. Empty by default — no tool is gated.

```yaml
agent:
  interruptOn:
    email-send: true
    file-delete:
      allowedDecisions: [approve, reject]  # subset of approve/edit/reject/respond
      description: "Delete a file permanently"
      rejectionMessage: "File deletion rejected by reviewer"

subAgentsInterruptOn:      # per-subagent overrides; absent key inherits the orchestrator's config
  coding:
    file-delete: true
```

- **`allowedDecisions`** restricts which reviewer decisions the tool accepts (at least one of `approve`, `edit`, `reject`, `respond`; defaults to all four).
- **`description`** customizes the approval prompt; **`rejectionMessage`** is the fallback feedback text when the user rejects without supplying their own.
- `subAgentsInterruptOn` applies the same shape per subagent; an explicit empty object disables interrupts for that subagent.

### Memory Consolidation

The `memory.consolidation` section schedules a periodic housekeeping job over memory context files: it dedupes entries by normalized body, prunes stale ephemeral memories, and promotes recent ones to canonical memory. It is opt-in and registers a `memory-consolidation` cron job when enabled. The job is mechanical maintenance — it skips `profile.md` and `reflection.md`, does not synthesize or semantically merge content, and promotion is a recency window rather than access-frequency analysis.

```yaml
memory:
  consolidation:
    enabled: false
    cron: "0 3 * * *"        # daily at 03:00
    retentionDays: 90        # prune ephemeral memories older than this
    promotionWindowDays: 7   # ephemeral memories from the last N days are promotion candidates
```

### Cloud Sandbox Providers

The `sandbox.cloud` section opts into remote sandbox execution environments. Credentials are never stored in config — they come from environment variables only.

```yaml
sandbox:
  cloud:
    enabled: false
    provider: e2b            # e2b | daytona | modal | runloop | deno | agentcore
    ttl: 3600                # sandbox TTL in seconds
    scope: thread            # thread | assistant | static
    timeout: 120000          # default execution timeout in ms
    env: {}                  # default env vars injected into the sandbox
    template: ""             # provider-specific template/image identifier
```

- **`scope`** controls the sandbox lifecycle: `thread` (one per conversation thread, default), `assistant` (one per assistant identity, shared across threads), or `static` (one long-lived sandbox for the process lifetime).
- **`provider`** is required when `enabled` is `true`.

### Sandbox File Transfer & Policy Hooks

The `sandbox.fileTransfer` section configures upload/download between the host and remote sandbox environments; `sandbox.policyHooks` adds programmatic access control in front of backend file operations.

```yaml
sandbox:
  fileTransfer:
    maxFileSize: 10485760    # 10 MB cap per transfer
    uploadMappings: {}       # host path → sandbox path defaults
    downloadMappings: {}     # sandbox path → host path defaults
  policyHooks:
    - name: write-quota
      hook: quota            # quota | contentFilter | auditLog
      operations: [write, edit]
      options:
        maxBytes: 104857600
```

- **Policy hooks** are evaluated before backend operations (`read`, `readRaw`, `write`, `edit`, `delete` — or all operations when `operations` is omitted). Evaluation is fail-closed: a hook error blocks the operation.
- Config is data, not code — each entry references a registered hook by name (`quota`, `contentFilter`, `auditLog`); unknown names fail config validation.

### Async Subagents

The `subAgentsAsync` section declares remote Agent Protocol subagents the orchestrator may launch in the background (`start_async_task` / `check_async_task` / `update_async_task` / `cancel_async_task` / `list_async_tasks` tools). It is experimental and off by default — the section defaults to `{}`, so the feature requires explicit opt-in per subagent. Dispatch is owned by the deepagents SDK (`createAsyncSubAgentMiddleware`, auto-wired by the presence of `graphId`); madz validates each entry at orchestrator startup (`src/agent/asyncSubagents.js`): `graphId` must be a non-empty string and `url` (when present) must pass the `api.allowlist` outbound policy — the same SSRF defense as webhook endpoints. Invalid entries are logged and skipped; startup never fails on a bad entry.

```yaml
subAgentsAsync:
  researcher:
    graphId: research-agent          # required; identifies the graph on the remote server
    url: https://agents.example.com  # optional; defaults to the local server (http://localhost:8123)
    headers: {}                      # optional; credentials resolved from the environment
    notifyParent: true               # optional; may the remote server wake the parent?
    mode: isolated                   # isolated | fork
```

- **Governance caveat:** async subagents run **remotely**. In-process governance — tool classifications (`TOOL_CLASSIFICATIONS`), `sandbox.permissions`, and the skills middleware — does **not** apply to them. The remote Agent Protocol server's own authentication and permissions govern what the subagent can do. A startup warning is emitted whenever at least one valid async subagent is configured.
- **Limitation:** `graphId` is validated non-empty only. Remote graphs live on remote servers, which own their graph registries — madz performs no local registry check.
- Completion notifications are delivered through the [webhooks](#webhooks) path when `webhooks.enabled` is true.

### Webhooks

The `webhooks` section delivers async subagent lifecycle notifications (`completed`, `failed`, `waiting`) to operator-configured HTTP endpoints. It lives in server-side config so the model cannot add an endpoint or enable delivery. The delivery module (`src/sandbox/webhookDelivery.js`) is wired into the orchestrator by the webhook lifecycle hook (`src/agent/webhookNotifyMiddleware.js`): when `webhooks.enabled` is true, the hook observes async subagent task notifications in the model-call message window and delivers each new outcome fire-and-forget. Endpoint URLs are validated against the `api.allowlist` outbound policy at orchestrator startup and again at delivery time. **Limitation:** synchronous (inline) subagents have no terminal-state emission point, so only async subagent task outcomes trigger webhooks.

```yaml
webhooks:
  enabled: false
  timeout: 30000        # per-attempt timeout in ms
  maxAttempts: 3        # first try plus two retries
  endpoints:
    ci:
      url: https://ci.example.com/hooks/madz
      events: [completed, failed]
      secret: ""        # HMAC-SHA256 signing secret, resolved from the environment
```

- The endpoint URL is validated against the outbound URL policy at config load and again at delivery time, so a bad entry cannot become an SSRF vector.
- The signing secret is a credential: resolve it from the environment (e.g. `WEBHOOKS_ENDPOINTS_<NAME>_SECRET`), never commit it.

### ACP Server

The `acp` section controls the Agent Client Protocol server (`src/acp/`) that exposes madz agents to IDEs and editors. It supports two transports: **stdio** (the default — the editor spawns madz as a child process and talks JSON-RPC over stdin/stdout) and **http** (a woodland-based server for containerized or remote deployments where the editor cannot spawn madz directly).

```yaml
acp:
  enabled: false
  transport: stdio        # stdio | http
  port: 3900              # http transport only
  host: 127.0.0.1         # http transport only; use 0.0.0.0 to expose beyond the container
  allowedOrigins: []      # http transport only; CORS origin allowlist
  maxConcurrentRequests: 5
  requestTimeoutMs: 120000
  exposeSkills: true
  loadMemory: true
  exposeSlashCommands: true
  auth:                   # http transport only — REQUIRED for non-loopback exposure
    apiKey: ""            # legacy single key
    apiKeys: ""           # multi-user `userId:secret[:role];...`
    jwtSecret: ""         # HS256 signing secret
  editor:
    type: ""              # e.g. zed, jetbrains, vscode, neovim
    workspaceRoot: ""     # defaults to cwd
    autoApprove: false    # auto-approve tool calls without user confirmation
```

- **`transport`** — `stdio` (default) when the editor spawns madz locally; `http` when madz runs in a container or remote host. The http transport serves JSON-RPC at `POST /acp` with SSE streaming for `acp/session/message`.
- **`auth`** — the http transport exposes madz to the network, so configure `auth` (or set `WEB_RELAY`-style env overrides). Without auth, requests pass through unauthenticated and the server logs a warning; the default loopback bind limits exposure. For non-loopback exposure, terminate TLS at a reverse proxy.
- **`autoApprove`** bypasses tool-call confirmation — leave it `false` unless the editor enforces its own review flow.
- The remaining booleans gate what the client sees: skills, memory context, and slash commands.

### Dynamic Prompt

The `dynamicPrompt` section appends declarative prompt fragments to the system message when a runtime feature flag is enabled in the run's context. It is opt-in; with no configuration, no dynamic sections are appended.

```yaml
dynamicPrompt:
  enabled: false
  maxSectionChars: 8000   # larger sections are dropped
  fragments:
    - when:
        featureFlag: beta_search
      text: "Search results may be incomplete in beta mode."
```

A fragment's text is appended only when the run's context has `featureFlags[featureFlag] === true` (see the multi-tenancy context schema in [FEATURES.md](./FEATURES.md)).

### Compiled Graphs

The `compiledGraphs` section registers pre-compiled LangGraph graphs as delegation targets. Each entry names a project-local module file and the exported graph variable.

```yaml
compiledGraphs:
  triage:
    path: ./graphs/triage.js   # project-local only; bare package specifiers are rejected
    name: triageGraph
    description: "Classifies inbound requests"
    tools: []                  # optional tool allowlist
    mode: isolated             # isolated | fork
```

> **Security note:** allowlisted module files execute at import time. Only point `path` at trusted project-local files.
