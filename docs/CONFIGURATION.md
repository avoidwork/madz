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

### Web SSH Terminal Relay

The `webRelay` section controls the browser-based SSH terminal relay, a standalone service (`src/web/relay.js`) that serves a terminal frontend and relays bytes between a browser terminal (xterm.js) and the container's shell. It is completely disconnected from the core agent engine — it does not bootstrap the LLM provider, orchestrator, skills, memory, scheduler, or checkpointer.

```yaml
webRelay:
  enabled: false
  host: 0.0.0.0
  port: 3000
  allowedOrigins:
    - http://localhost:3000
  maxSessions: 5
  idleTimeoutMs: 300000
```

- **`enabled`** — enable the relay. It is opt-in via the `WEB_RELAY_ENABLED=true` env var, which maps to `config.webRelay.enabled` through the config loader's schema-driven reverse map.
- **`host`** — bind address. Must be `0.0.0.0` to be reachable from outside the container.
- **`port`** — web server port. The user specifies the exposed port and does port mapping by config; the Dockerfile does not hardcode EXPOSE.
- **`allowedOrigins`** — allowed Origin values for WebSocket upgrades. This is the primary defense against cross-site WebSocket hijacking (CSWSH). The default (`http://localhost:3000`) is tied to the default port, so **if you change the port you must also update `allowedOrigins` to match**.
- **`maxSessions`** — max concurrent terminal sessions.
- **`idleTimeoutMs`** — idle time in ms after which a session is closed.

The frontend is air-gapped: woodland (a standalone secure HTTP framework) serves the static assets, and the xterm.js assets are bundled locally under `web/vendor/` with no CDN dependency. The WebSocket relay is attached to the underlying http server's `upgrade` event, restricted to the `/ws` route only.

**Environment variable overrides:**

| Variable             | Default  | Description                          |
| -------------------- | -------- | ------------------------------------ |
| `WEB_RELAY_ENABLED`  | `false`  | Enable the web SSH terminal relay    |
| `WEB_RELAY_PORT`     | `3000`   | Web server port for the relay        |
