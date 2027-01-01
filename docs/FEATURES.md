# Features

The built-in capabilities of the madz harness — providers, agents, tools, MCP, skills, memory, sandbox, telemetry, vector search, and cron scheduling.

### Onboarding

On first launch, `madz` starts an interactive onboarding flow that collects your profile — attractor (primary interest), expertise areas, dev tools, communication style preferences. This profile is stored as `memory/context/profile.md` and is loaded into the system prompt every session, making madz deeply personalized from the very first message. To re-trigger onboarding, delete `memory/context/profile.md` and restart.

### LLM Provider Abstraction

Configurable provider dispatch with rate limiting and context-window trimming. madz talks to its model through the OpenAI chat-completions API, so it works with **any OpenAI-compatible endpoint** — OpenAI, Ollama, vLLM, LiteLLM, LM Studio, llama.cpp, and others. Point `OPENAI_BASE_URL` at the server and `OPENAI_MODEL` at the model; local providers typically need no API key.

The active provider is selected by the `enabled` flag on each provider block in `config.yaml` (or the matching `*_ENABLED` env var), not by config position or `type`. **OpenAI is enabled by default.** To switch to GitHub Copilot, set `COPILOT_ENABLED=true` (and optionally `OPENAI_ENABLED=false`). Copilot authenticates via GitHub OAuth device flow — a bearer token is persisted to `memory/auth.json` and refreshed automatically, so no API key is required. For GitHub Enterprise Cloud (GHEC) deployments, set `COPILOT_ENTERPRISE_URL` to derive the API base.

To run against models deployed in an Azure OpenAI / Microsoft Foundry resource, set `AZURE_OPENAI_ENABLED=true` and provide `AZURE_OPENAI_API_KEY`, `AZURE_OPENAI_ENDPOINT` (or `AZURE_OPENAI_API_INSTANCE_NAME`), and `AZURE_OPENAI_API_DEPLOYMENT_NAME` (the deployment name acts as the model). `AZURE_OPENAI_API_VERSION` is optional. The Azure provider is backed by `AzureChatOpenAI` and reads authentication exclusively from environment variables — the key is never written to config or logged.

To run against foundation models (Claude, Llama, Nova, etc.) hosted in Amazon Bedrock, set `BEDROCK_ENABLED=true` and provide `BEDROCK_AWS_REGION` (falling back to `AWS_REGION`) and a `model` (a model ID, a cross-region inference profile ID like `us.anthropic.claude-sonnet-4-6`, or an application inference profile ARN via `applicationInferenceProfile`). Authentication is resolved in precedence order: `AWS_BEARER_TOKEN_BEDROCK` (bearer token), then the `BEDROCK_AWS_ACCESS_KEY_ID` / `BEDROCK_AWS_SECRET_ACCESS_KEY` pair (with optional `BEDROCK_AWS_SESSION_TOKEN` for temporary credentials), then the default AWS credential provider chain (`AWS_PROFILE`, SSO, IAM role, ECS/EC2 metadata). The Bedrock provider is backed by `ChatBedrockConverse` and never writes credentials to config or logs. Grant least-privilege IAM permissions — `bedrock:InvokeModel` and `bedrock:InvokeModelWithResponseStream` — to the role or user that runs madz.

### LLM Response Caching

There is no LLM response cache. An earlier cache-aside LRU layer (`src/cache/llm_cache.js`, `getCacheKey()`, conditional caching on tool usage) was removed; no cache module exists in `src/` and no call path consults one. `config.lru` (`schemas/lru.js`) survives in the schema but is currently vestigial — nothing in `src/` or `index.js` reads it.

### Agent

Uses the [Deep Agents](https://github.com/langchain-ai/deepagentsjs) library to orchestrate a primary agent with a family of specialized subagents. The orchestrator routes tasks automatically — each subagent has a focused system prompt and a curated tool set matched to its domain.

**Built-in subagents:**

Tool access below is the madz tool set each agent receives via `TOOL_CLASSIFICATIONS` in `src/tools/index.js`. All subagents also carry the deepagents filesystem tools (`readFile`, `writeFile`, `patch`, `searchFiles`), which are not listed here.

| Agent            | Purpose                                                                                                                   | Tool Access                                                                                                                                                                                                                                                                                                        |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `code-review`    | Structured code reviews covering bugs, security, style, performance                                                       | `clarify`, `skill`, `date`, `memory`, `todo`, `process`, `git`, `agents`, `code`, `getConfig`                                                                                                                                                                                                                |
| `coding`         | Code implementation with read-before-write discipline, complete shipping, convention adherence, and dead-code elimination | `clarify`, `skill`, `date`, `image`, `memory`, `todo`, `process`, `agents`, `web`, `docx`, `pptx`, `xlsx`, `pdf`, `email`, `spreadsheet`, `calendar`, `pdf`, `dns`, `pptx`, `api`, `graphql`, `json`, `yaml`, `data`, `webhook`, `code`, `getConfig`   |
| `debug`          | Error tracing, reproduction, and fix proposals                                                                            | `clarify`, `skill`, `date`, `image`, `memory`, `todo`, `process`, `docx`, `pptx`, `xlsx`, `pdf`, `email`, `spreadsheet`, `calendar`, `pdf`, `dns`, `pptx`, `api`, `graphql`, `json`, `yaml`, `data`, `webhook`, `code`, `getConfig`                                     |
| `documentation`  | Documentation updates, API docs generation, changelog maintenance                                                         | `clarify`, `skill`, `date`, `image`, `memory`, `todo`, `sampling`, `audio`, `docx`, `pptx`, `xlsx`, `pdf`, `email`, `spreadsheet`, `calendar`, `pdf`, `dns`, `pptx`, `api`, `graphql`, `json`, `yaml`, `data`, `webhook`, `code`, `getConfig` |
| `performance`    | Performance benchmarking, bottleneck identification, optimization suggestions                                             | `clarify`, `cronJob`, `skill`, `date`, `memory`, `todo`, `process`, `calendar`, `code`, `getConfig`                                                                                                                                                                                             |
| `research`       | Multi-step research with source tracking and comprehensive reports                                                        | `clarify`, `skill`, `date`, `image`, `memory`, `todo`, `session`, `web`, `docx`, `pptx`, `xlsx`, `pdf`, `email`, `spreadsheet`, `calendar`, `pdf`, `dns`, `pptx`, `api`, `graphql`, `json`, `yaml`, `data`, `webhook`, `code`, `getConfig`                    |
| `search`         | Multi-source search (web, docs, codebase) with synthesis                                                                  | `clarify`, `skill`, `date`, `image`, `memory`, `todo`, `session`, `web`, `docx`, `pptx`, `xlsx`, `pdf`, `email`, `spreadsheet`, `calendar`, `pdf`, `dns`, `pptx`, `api`, `graphql`, `json`, `yaml`, `data`, `webhook`, `code`, `getConfig`                    |
| `security-audit` | Security scanning, dependency auditing, vulnerability detection                                                           | `clarify`, `cronJob`, `skill`, `date`, `memory`, `todo`, `agents`, `code`, `getConfig`                                                                                                                                                                                                                       |
| `seoAnalyst`     | SEO analysis — keyword density, meta description generation, SERP analysis, content optimization                          | `skill`, `code`                                                                                                                                                                                                                                                                                              |
| `testing`        | Test generation, gap analysis, and coverage improvements                                                                  | `clarify`, `skill`, `date`, `memory`, `todo`, `code`, `getConfig`                                                                                                                                                                                                                                            |
| `textEditor`     | Text processing — summarize, rewrite, tone adjustment, grammar correction, shorten, expand                                | `skill`                                                                                                                                                                                                                                                                                                            |
| `translator`     | Multi-language translation and language detection                                                                         | `skill`                                                                                                                                                                                                                                                                                                            |

**Default subagent temperatures:**

| Agent            | Temperature | Rationale                                      |
| ---------------- | ----------- | ---------------------------------------------- |
| `code-review`    | 0.1         | Maximum precision for review                   |
| `coding`         | 0.3         | Balanced creativity and precision              |
| `debug`          | 0.2         | Precision work                                 |
| `documentation`  | 0.3         | Balanced output                                |
| `performance`    | 0.2         | Structured analysis                            |
| `research`       | 0.5         | Exploratory research                           |
| `search`         | 0.5         | Exploratory search                             |
| `security-audit` | 0.1         | Maximum precision for security analysis        |
| `seoAnalyst`     | 0.3         | Analytical precision with room for insight     |
| `testing`        | 0.2         | Structured, deterministic output               |
| `textEditor`     | 0.4         | Balanced creativity and precision for language |
| `translator`     | 0.3         | Nuanced translation with cultural fidelity     |

Temperatures are configurable via `subAgentsTemperature` in `config.yaml` or environment variables (`SUB_AGENTS_TEMPERATURE_<AGENT_NAME>`).

Agent definitions are consolidated in `src/agent/agentDefinitions.js` (a data-driven config mapping each agent name to its prompt file and description), with the system prompts in `prompts/*.md`. Tool access is gated by `TOOL_CLASSIFICATIONS` in `src/tools/index.js` — each tool declares which agent types it serves, and the orchestrator filters tools per agent at runtime.

The orchestrator also manages two filesystem backends via the deepagents `CompositeBackend`: the core working directory and the memory context directory.

**Subagent execution modes:** Subagents run isolated by default. `agent.subagentForkMode` is a global kill switch — when `false` (the default), any `mode: "fork"` declared on an agent definition is stripped before the spec reaches the deepagents SDK; when `true`, fork-capable agents inherit the parent's conversation history (compacted) at the cost of prompt-cache prefixes. The QuickJS code interpreter's `task()` global can dispatch subagents directly, gated by the `agent.interpreterSubagents` allowlist (empty = all configured subagents) and capped by `agent.interpreterSubagentConcurrency` (default 8). The `compiledGraphs` config section registers pre-compiled LangGraph graphs as additional delegation targets — see [CONFIGURATION.md](./CONFIGURATION.md#compiled-graphs).

**Async subagents:** The `subAgentsAsync` config section declares remote Agent Protocol subagents the orchestrator launches in the background (experimental, off by default — explicit opt-in per subagent). Dispatch is owned by the deepagents SDK; madz validates each entry at startup (url against the `api.allowlist` outbound policy, non-empty `graphId`) and skips invalid entries with a warning. **Governance caveat:** async subagents run remotely, so in-process governance (tool classifications, sandbox permissions, skills middleware) does not apply — the remote Agent Protocol server's own auth/permissions govern. Completion notifications are delivered through the webhooks path — see [CONFIGURATION.md](./CONFIGURATION.md#async-subagents).

### Built-in Tools

All built-in tools are defined in `src/tools/` and registered as LangChain tools, gated by sandbox permissions.

| Tool                 | Description                                                                                                                                                                                                                                                                                                                                                                                             |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agents`             | Scan for `AGENTS.md` workspace rules files in a target directory. Returns file contents or empty string.                                                                                                                                                                                                                                                                                                |
| `api`                | REST API client (GET/POST/PUT/DELETE/PATCH/HEAD/OPTIONS) with query, JSON, raw and form bodies. Authenticates through named server-side credential profiles (bearer, basic, apikey) so tokens never appear in model input. Re-validates every redirect hop, enforces a streamed byte cap and timeout, retries transient failures, and rate limits per host. Policy comes from the `api` config section. |
| `archive`            | Create, extract, and list archives. Formats: zip, tar, gzip. All source and destination paths are validated against the sandbox allowlist, and extraction guards against path traversal.                                                                                                                                                                                                                 |
| `audio` | Audio domain tool. Dispatches on an `action` enum: `transcribe` (convert an audio file to text, using the OpenAI audio/transcriptions endpoint when an API key is set and falling back to a local Whisper model) and `speak` (convert text to speech via OpenAI TTS, saving MP3 to `config.memory.toolsDir`). |
| `calendar`           | Read, create, and manage calendar events via Google Calendar API.                                                                                                                                                                                                                                                                                                                                       |
| `clarify`            | Ask the user a clarification question with optional choices, shown as a numbered list; a numeric reply (`2`, `2.`, `2)`) is returned as the chosen option. The question and answer are logged to `memory/tools/clarifications.md` (best-effort). Zero permissions — always registered.                                                                                                                                                                                                                                                                                          |
| `code`               | Search and index project source code via a sqlite-vec vector store. Use action `search` to find code by meaning (hybrid vector + keyword, full-text, or vector similarity), or action `index` to build or refresh the index for a project.                                                                                                                                                             |
| `config`             | Get the full harness configuration as a parsed JSON object, with secrets masked. Calls `loadConfig()` and returns the result with any apiKey/secret/token values replaced by `***`. Requires only `filesystem:read` permission.                                                                                                                                                                        |
| `confluence`         | Confluence tool. Actions: search, get, create, update, delete, spaces, pages, labels, attachments. Targets Confluence Cloud REST API v2 by default, or Data Center REST API v1 when `confluence.api` is `dc`.                                                                                                                                                                                           |
| `cronJob`            | Manage scheduled cron jobs — create, list, update, pause, resume, run, remove. Persisted to `memory/schedules/`. Available to the orchestrator agent.                                                                                                                                                                                                                                                   |
| `data`               | Format conversion between JSON, YAML, and CSV.                                                                                                                                                                                                                                                                                                                                                          |
| `date`               | Return current date/time in ISO 8601 UTC or human-readable format. Zero permissions — always registered.                                                                                                                                                                                                                                                                                                |
| `decision`           | Make fast, structured decisions using a local decision model via the SystemOne `/v1/systemone` endpoint. Accepts a `state` (string or JSON object/array) and a `questions` record (each with a `type` of `choice`, `noul`, or `score`), returning structured answers. Config-gated — only registered when `agent.decision.baseUrl` is set.                                                                   |
| `diagram`            | Render mermaid or graphviz diagram specs to SVG or PNG. The output path is validated against the sandbox allowlist.                                                                                                                                                                                                                                                                                      |
| `discovery`          | Filesystem discovery tool. Actions: ls (list directory entries), glob (match files by glob pattern), grep (search file contents via ripgrep with native fallback). Every path is validated against the sandbox allowlist. Read-only — requires only `filesystem:read`.                                                                                                                                  |
| `dns` | DNS domain tool. Dispatches on an `action` enum covering name.com operations — domains, DNS records, transfers, email/URL forwarding, vanity nameservers, DNSSEC, webhook notifications, orders, refunds, TLD pricing, and contact verification. |
| `docx`               | Read and extract content from `.docx` (Word) documents.                                                                                                                                                                                                                                                                                                                                                 |
| `email`              | Read, send, manage drafts, organize, and search emails. Actions: `read`, `send`, `draftSave`, `draftList`, `draftUpdate`, `draftDelete`, `organize`, `search`. Requires email provider credentials via environment variables.                                                                                                                                                                           |
| `env`                | Read environment variables from `process.env`. Pass `{ name: 'VAR' }` to read a single variable, or `{ all: true }` to return the full environment. Values are returned in the structured result and are never logged.                                                                                                                                                                                  |
| `file`               | File system tool. Actions: read (text file with line numbers; offset and/or limit paginate; binary files are refused), write (create/overwrite, atomic), append, edit, delete, list, mkdir, move, copy.                                                                                                                                                                                                |
| `git`                | Git tool. Actions: status, diff, log, branch, add, commit, push, pull, checkout, switch, merge, rebase, stash, show, tag, worktree, remote, rev-parse, ls-remote, fetch, describe, restore, reset, blame, cherry-pick, revert, rm, mv, clean, merge-base, ls-files, check-ignore, config, apply, clone, init, submodule.                                                                                  |
| `graphql`            | GraphQL client with depth/complexity limits, introspection support, and rate limiting.                                                                                                                                                                                                                                                                                                                  |
| `image`              | Unified image tool. Actions: `read` (read an image from disk and return a base64 data-URI `image_url` content block for LLM vision analysis), `resize`, `metadata`, `convert`, and `generate` (generate an image via FAL.ai flux/klein API).                                                                                                                                                              |
| `jira`               | JIRA tool. Actions: search, get, create, update, delete, transitions, transition, comment, assign, projects, issueTypes, statuses, fields, users, remoteLinks. Targets the JIRA Data Center REST API v2.                                                                                                                                                                                               |
| `json`               | JSON parse, serialize, transform, filter, and access operations.                                                                                                                                                                                                                                                                                                                                        |
| `mcp`                | Inspect the configured MCP servers and their auth status. Use action `list` to enumerate configured servers and their discovered tools, `tokens` to retrieve the access token and auth status, `endpoints` to discover OAuth endpoints, `auth` to run the OAuth lifecycle, or `status` to derive the auth state.                                                                                          |
| `memory`             | Persistent key-value memory with CRUD actions (create, read, update, delete, list). Each entry stored as `.md` in `memory/context/` with `createdDate`/`updatedDate` metadata.                                                                                                                                                                                                                          |
| `nosql`              | NoSQL tool. Runs operations against mongodb or redis databases. Connection details are attached server-side from config; the model never supplies them.                                                                                                                                                                                  |
| `pdf` | PDF domain tool. Dispatches on an `action` enum: `read` (extract text content from a PDF to markdown), `generateHtml`, `generateMarkdown`, `merge`, `split`, `watermark`, `signature`, and `annotate`. |
| `poppy`              | Poppy (Personal Agent Protocol) tool. Dispatches on an `action` enum: discover, identity, session, oauth, verify, browser, tasks, extensions, security. Requires `network:outbound`.                                                                                                                                                     |
| `pptx` | PowerPoint domain tool. Dispatches on an `action` enum: `read` (extract a presentation to markdown, returning slide titles, bullet points, and speaker notes) and `create` (build a presentation from structured content). The `create` action requires `filesystem:write`. |
| `process`            | Execute shell commands and manage background processes. Actions: start (launch command), list (show all), log (read stdout/stderr), wait (wait for exit), kill (SIGTERM/SIGKILL), write (send stdin data), pause (SIGSTOP), resume (SIGCONT).                                                                                                                                                           |
| `sampling`           | Capture emotional moments as ephemeral memories. Rate-limited to 1 per 60 minutes. Stored with `expiresAt` frontmatter.                                                                                                                                                                                                                                                                                 |
| `session` | Session domain tool. Dispatches on an `action` enum: `search` (retrieve, keyword-search, or browse past conversations) and `reflection` (read session files, filter by date window and ignore patterns, and extract user messages as structured data). |
| `skill` | Skills domain tool. Dispatches on an `action` enum: `load` (return the full SKILL.md body plus a sampled inventory of the skill's supporting files) and `create` (create a new Agent Skills spec-compliant skill, validating name and description before writing). The `create` action requires `filesystem:write`. |
| `slack` | Slack messaging tool. Actions: `send` (post a message to a channel or DM), `receive` (drain inbound messages from the durable inbox — conversation mode only), `listChannels` (list channels available to the bot). Gated on `slack.enabled` (default `false`); credentials come from `SLACK_BOT_TOKEN` and, for conversation mode, `SLACK_APP_TOKEN`. See [Slack configuration](CONFIGURATION.md#slack). |
| `spreadsheet`        | Spreadsheet computation and analysis. Actions: compute (sum, average, count, min, max, formula, median, stddev, variance), generate (create XLSX with formulas), analyze (pivot tables, filtering, groupBy, stats, percentile), csvImport, csvExport, modify (add/modify/delete cells and sheets), export (XLSX, CSV, JSON).                                                                            |
| `sql`                | SQL tool. Runs parameterized SQL queries against postgres, sqlite, or mysql databases. Connection details are attached server-side from config; the model never supplies them.                                                                                                                                                            |
| `todo`               | Task management with key-based CRUD. Actions: read (get all todos), create (add by key), update (modify by key), complete (mark done by key), delete (remove by key), list (all or filter by pending/completed), clear (remove all). Persists to `memory/tools/todo.json`.                                                                                                                              |
| `web` | Web domain tool. Dispatches on an `action` enum: `search` (query a search backend — DuckDuckGo, Google, Bing, SearXNG, Custom, Tavily, Exa, Brave, or Firecrawl) and `browse` (drive a real headless Chromium browser — click, type, fill, navigate, press keys, screenshot, extract DOM text, wait for selectors, and evaluate JavaScript). |
| `webhook`            | Webhook CRUD and HMAC verification with URL validation.                                                                                                                                                                                                                                                                                                                                                 |
| `xlsx`               | Read and extract content from `.xlsx` (Excel) spreadsheets.                                                                                                                                                                                                                                                                                                                                             |
| `yaml`               | YAML parse, serialize, transform, filter, and access operations.                                                                                                                                                                                                                                                                                                                                        |

**Deep Agents tools:** Core filesystem operations (`readFile`, `writeFile`, `patch`, `searchFiles`) are provided by [deepagentsjs](https://github.com/langchain-ai/deepagentsjs) and are not listed as madz-built-in tools. Task management is provided by the madz `todo` tool above.

**MCP tools:** Tools exposed by [Model Context Protocol](https://modelcontextprotocol.io) servers are discovered at runtime from the `mcp` config section and registered alongside the built-in tools. They are dynamic — not part of the static table above. See [MCP Servers](#mcp-servers).

### MCP Servers

madz supports [Model Context Protocol](https://modelcontextprotocol.io) (MCP) servers, letting you plug in external tools and data sources declaratively via `config.yaml`. At startup, madz connects to each configured server, discovers its tools, and registers them alongside the built-in tools.

#### Configuration

Add a root-level `mcp` key. Each server is a named entry under it, specifying a transport and its connection parameters:

```yaml
mcp:
  docs:
    transport: http
    url: https://docs.langchain.com/mcp
  local-fs:
    transport: stdio
    command: npx
    args: ["-y", "@modelcontextprotocol/server-filesystem", "/path"]
    env:
      API_KEY: "${MCP_API_KEY}"
  legacy:
    transport: sse
    url: https://example.com/mcp
```

The shipped `config.yaml` ships an empty `mcp: {}` section, so no MCP servers are registered by default. Configure servers either here or via environment variables (below).

#### Environment variables

MCP servers can be configured entirely via environment variables, without editing `config.yaml`. Each server is a named record, and its fields map to `MCP_<SERVER>_<FIELD>` in UPPER_SNAKE form:

| Config path                    | Env var                        |
| ------------------------------ | ------------------------------ |
| `mcp.<name>.agents`            | `MCP_<NAME>_AGENTS_0`, `_1`, ... |
| `mcp.<name>.args`              | `MCP_<NAME>_ARGS_0`, `_1`, ... |
| `mcp.<name>.authProvider.callbackHost` | `MCP_<NAME>_AUTH_PROVIDER_CALLBACK_HOST` |
| `mcp.<name>.authProvider.callbackPort` | `MCP_<NAME>_AUTH_PROVIDER_CALLBACK_PORT` |
| `mcp.<name>.authProvider.flow` | `MCP_<NAME>_AUTH_PROVIDER_FLOW` |
| `mcp.<name>.authProvider.scopes` | `MCP_<NAME>_AUTH_PROVIDER_SCOPES_0`, `_1`, ... |
| `mcp.<name>.command`           | `MCP_<NAME>_COMMAND`           |
| `mcp.<name>.env.<KEY>`         | `MCP_<NAME>_ENV_<KEY>`         |
| `mcp.<name>.headers`           | `MCP_<NAME>_HEADERS` (base64 JSON) |
| `mcp.<name>.transport`         | `MCP_<NAME>_TRANSPORT`         |
| `mcp.<name>.url`               | `MCP_<NAME>_URL`               |

For example, to register a remote Streamable HTTP server and a local stdio server:

```bash
export MCP_DOCS_TRANSPORT=http
export MCP_DOCS_URL=https://docs.langchain.com/mcp
export MCP_LOCALFS_TRANSPORT=stdio
export MCP_LOCALFS_COMMAND=npx
export MCP_LOCALFS_ARGS_0=-y
export MCP_LOCALFS_ARGS_1=@modelcontextprotocol/server-filesystem
export MCP_LOCALFS_ARGS_2=/path
export MCP_LOCALFS_ENV_API_KEY=secret
```

The `env` record materializes as a flat `string -> string` map — `MCP_<NAME>_ENV_<KEY>` sets `mcp.<name>.env.<KEY>`, not a nested object. The `agents` and `authProvider.scopes` values are arrays, so each element is set with an indexed env var (e.g. `MCP_DOCS_AGENTS_0=search`, `MCP_DOCS_AGENTS_1=research`).

The `headers` record is set via a single `MCP_<NAME>_HEADERS` env var whose value is a base64-encoded JSON object mapping header names to values. This lets you express arbitrary HTTP header names (including hyphens) without colliding with the loader's env-var-to-config-path mapping, since environment variable names cannot contain hyphens:

```bash
export MCP_DOCS_HEADERS=$(printf '%s' '{"X-Api-Key":"secret","X-Tenant-Id":"tenant-1"}' | base64)
```

This materializes `mcp.docs.headers` as `{"X-Api-Key": "secret", "X-Tenant-Id": "tenant-1"}`. Use it for services that authenticate with a bearer token in a custom header rather than the conventional `Authorization` header.

#### Transports

| Transport | Fields                                    | Description                                                 |
| --------- | ----------------------------------------- | ----------------------------------------------------------- |
| `http`    | `url`, `headers?`, `authProvider?`        | Streamable HTTP — the default for remote servers.           |
| `sse`     | `url`, `headers?`, `authProvider?`        | HTTP + SSE, for backwards compatibility with older servers. |
| `stdio`   | `command`, `args`, `env?`                 | Local, process-spawned server (e.g., `npx`-launched).       |

#### OAuth2 authentication

`http` and `sse` servers can authenticate to OAuth2-protected services (e.g. base44.com) via two optional fields:

- **`headers`** — a flat `string -> string` record of HTTP headers sent with each request (e.g. `Authorization: "Bearer <token>"`).
- **`authProvider`** — an OAuth2 provider passed through to `@langchain/mcp-adapters`. It must be either an `OAuthClientProvider` (with `redirectUrl`, `clientMetadata`, and the SDK methods) or an `AuthProvider` (with a `token()` method). madz does not validate its internal shape — the library owns it.

```yaml
mcp:
  base44:
    transport: http
    url: https://base44.com/mcp
    headers:
      Authorization: "Bearer ${BASE44_TOKEN}"
    authProvider:
      token: "${BASE44_TOKEN}"
```

Credentials should come from environment variables (e.g. `${BASE44_TOKEN}`), never be committed to `config.yaml`. The `stdio` transport does not accept these fields.

##### Built-in OAuth2 flows

The built-in `authProvider` supports two OAuth2 flows, selected by the `flow` field:

- **`flow: "browser"`** — the OAuth2 authorization-code + PKCE flow. madz runs an ephemeral HTTP callback server bound to the configured `callbackIp` (default `0.0.0.0`) on the configured `callbackPort` (default `3000`), exposes a `redirectUrl` pointing at `http://<callbackHost>:<port>/callback` (default `callbackHost` is `localhost`), surfaces the authorization URL to the user, and exchanges the captured code for tokens. This flow bridges a containerized madz process to a host OS browser: the user completes authorization in their browser and the container captures the resulting code. The default `callbackIp: "0.0.0.0"` binds all interfaces so the host browser's redirect can reach the callback server through a forwarded container port; publish the container port to the host (e.g. `-p 3000:3000` or the docker-compose `ports:` mapping). `callbackHost` is the host the browser reaches in the redirect URL and is separate from the bind IP; set `callbackHost` to the host-reachable address if it differs from `localhost`. Set `callbackIp: "127.0.0.1"` to restrict binding to the loopback interface.
- **`flow: "device"`** — the OAuth 2.0 Device Authorization Grant (RFC 8628). madz requests a device code, surfaces the `verification_uri` + `user_code`, and polls the token endpoint until the user approves. This flow needs no host browser and no redirect URI, so it works even when the container port is not published.

```yaml
mcp:
  protected:
    transport: http
    url: https://example.com/mcp
    authProvider:
      flow: "browser"
      callbackPort: 3000
      scopes: ["app:mcp", "offline"]
```

When `flow` is omitted, the provider falls back to the non-interactive `@langchain/auth` hosted flow. The `callbackPort` is only used by the `browser` flow; when set to `0`, the OS assigns a free port.

##### Inspecting MCP auth state

The built-in `mcp` tool exposes the OAuth state for a configured server via its `action` enum. In addition to `list` (enumerate servers/tools) and `tokens` (retrieve the access token and auth status), the tool supports three actions that require a `server` name:

- **`endpoints`** — discovers and surfaces the OAuth endpoints for a server by fetching `/.well-known/oauth-authorization-server` (RFC 8414), falling back to OIDC discovery (`/.well-known/openid-configuration`) when the first is absent. It returns the resolved `authorization_endpoint` and `token_endpoint`. The discovery URL is validated to be within the configured server's origin (SSRF guard), and the response shape is validated. Discovery is surfaced through the tool layer so the agent can see and verify the endpoints; no provider-side discovery is performed.
- **`auth`** — orchestrates the OAuth lifecycle for a server: runs the SDK `auth()` flow via the provider's `redirectToAuthorization` and persists the resulting tokens via `saveTokens`. It reuses the provider's existing primitives rather than reimplementing the lifecycle. The SDK handles token refresh on a 401; madz does not perform its own refresh.
- **`status`** — derives and reports the auth state for a server from the token store (reusing the `tokens` logic): whether a token entry exists, whether the access token is valid, and the resulting flow state (`authenticated` | `no-token`).

#### Classifying tools

Each server can carry an optional `agents` list that determines which agent types receive its tools. When absent, tools default to the orchestrator only.

```yaml
mcp:
  local-fs:
    transport: stdio
    command: npx
    args: ["-y", "@modelcontextprotocol/server-filesystem", "/path"]
    agents: ["coding", "search"] # tools go to these subagents
```

- **No `agents`** → tools are added to the orchestrator.
- **`agents: ["coding", "search"]`** → tools are delegated to those subagents only.
- **`agents: ["orchestrator", "coding"]`** → tools are available to both the orchestrator and the `coding` subagent.

The MCP server only exposes the tool (name, schema, handler). The `agents` classification is a madz-specific extension — it lives in your config, not on the server.

#### Behavior

- MCP tools are **dynamic** — discovered at runtime, so they are appended to the tool list rather than added to the static `TOOLS` map.
- A server that fails to connect logs a warning and is **skipped** — startup never crashes on a bad server.
- The adapter stays open for the agent's lifetime and is closed on shutdown.
- Tool names are prefixed with the server name (e.g., `local-fs_read_file`) to avoid collisions.

### Decisioning Models

The `decision` tool wraps the SystemOne `/v1/systemone` endpoint (which follows TypeSafe's Jev API) for fast, structured classification — routing a support ticket, checking a request against a policy, or scoring against a rubric. It uses a local decision model such as **tev1** from Together AI, fine-tuned from Qwen3.5 in 4B and 0.8B sizes. You give it a `state` (the text to judge) and a set of `questions`, and it selects an answer based on likely outcome, returning the probability of each option.

Unlike a chat model, a decision model is not an agentic loop — it does not tool-call or iterate. It returns structured answers from a single request, which is why it's exposed as a tool rather than a subagent.

**Configuration** lives under `agent.decision`. `baseUrl` is the activation switch — an empty string means the tool is not registered, so an unconfigured install is unaffected:

```yaml
agent:
  decision:
    baseUrl: "" # empty = tool not registered
    model: tev1:4b
```

Set `baseUrl` to your local Ollama instance (e.g. `http://localhost:11434`) to enable it. Requires **Ollama 0.35+**, and the model is pulled via `ollama pull tev1:4b` (4.5GB, 256K context) or `ollama pull tev1:0.8b` (812MB).

**Question types:**

| Type     | `criteria`                                                                                         | Answer fields                                                                 |
| -------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `choice` | An object mapping each option to a description (use `null` to let the option name describe itself) | `choice`, `probabilities`, `confidence`                                       |
| `noul`   | Optional `{ "true": "...", "false": "..." }` to describe each side                                 | `noul`, the probability that the answer is true                               |
| `score`  | An array of level descriptions, lowest first (levels numbered from 0)                              | `score` (probability-weighted level), `legend`, `probabilities`, `confidence` |

**Notes:**

- Use `/v1/systemone`, not the regular chat endpoint — in a regular chat, tev1 tends to reply in prose.
- Keep inputs short: every question is scored with the full state and question set in its prompt, and tev1 runs at ~2,000 tokens context. The longest training example is ~1,500 tokens.
- `choice` and `score` questions take 2–26 options (tev1 was trained on 2–24). Add a `none` option if none of your options might fit.
- Request bodies are limited to 64 KiB.
- It can be wrong — don't let it be the only check on a high-stakes decision.

### File Path Autocomplete

While typing in the input bar, type `@` followed by a path fragment to open a live file picker. It globs the active project directory (excluding `node_modules`, `.git`, and `dist`), filters by a case-insensitive substring match, and lists matching files and directories sorted alphabetically by locale collation. Directories are marked with a trailing `/` so they are distinguishable from files. A rotating window shows up to 3 options at a time with the `▸` indicator.

The picker owns all input while open: printable characters refine the filter, backspace deletes, left/right move the cursor, up/down navigate the list, Enter inserts the selected path, and Escape closes without selecting. When a directory is selected, its path is inserted with the trailing `/` preserved so the agent receives an unambiguous directory path. The filter is always a substring match — never interpolated into a glob pattern — so glob metacharacters are treated literally.

### Command Autocomplete

While typing a `/` command, a `CommandPicker` (`src/tui/commandPicker.js`) opens to suggest registered commands and skill names. It filters by a case-insensitive substring match, shows a rotating window of up to 3 options with a `→` indicator, and owns all keystrokes while open: printable characters insert at the cursor, backspace deletes, left/right move the cursor, up/down navigate the list, Enter inserts the selected command (with a trailing space so the picker closes), and Escape closes without selecting.

### Active Project

The active project is the directory the file picker globs and the agent treats as its working root. It defaults to the launch directory (`config.cwd`). Use `/projects` to open the projects panel, which lists directories under `./projects/` — select one to set it as the active project, or select `(clear active project)` to reset it to the default. You can also run `/projects clear` directly. The active project is shown in the status bar and can be toggled via the `statusBar.project` config option.

### Skills Registry

Auto-discovers Agent Skills spec-compliant skills from a `skills/` directory structure. Each skill directory contains a `SKILL.md` file with YAML frontmatter (`name` required, 1-64 lowercase alphanumeric + hyphens; `description` required, 1-1024 characters; optional `license`, `compatibility`, `metadata`). Supports optional `scripts/` subdirectory containing executable scripts (detected by extension: `.py`, `.sh`, `.js`, `.rb`, `.ts`). The `skill` tool's `create` action lets agents create new skills programmatically — validating spec constraints before writing `SKILL.md` and optionally scaffolding a `scripts/` directory.

Bundled skills in `.skills/` always take precedence over a user skill of the same name in `skills/`, regardless of scan order; the user skill is ignored with a warning.

### Permission Gating

Built-in tools are registered only when their required permissions are enabled for the session. Tools like `date` have zero permissions and always register.

| Permission Required                                         | Tools                                                                                                                                                   |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| _(none)_                                                    | `clarify`, `date`                                                                                                                       |
| `env:read`                                                  | `env`                                                                                                                                                   |
| `filesystem:exec` + `process:spawn`                         | `process`                                                                                                                                               |
| `filesystem:read`                                           | `agents`, `session`, `docx`, `pptx`, `xlsx`, `skill`, `json`, `yaml`, `data`, `config`, `discovery` |
| `filesystem:read` + `filesystem:write`                      | `memory`, `todo`, `spreadsheet`, `webhook`, `code`, `file`, `archive`                                                                       |
| `filesystem:read` + `filesystem:write` + `network:outbound` | `pdf`, `sql`, `nosql`                                                                                                             |
| `filesystem:read` + `network:outbound`                      | `image`, `audio`                                                                                                                 |
| `filesystem:write`                                          | `sampling`, `diagram`                                                                                      |
| `network:outbound`                                          | `cronJob`, `web`, `email`, `calendar`, `dns`, `api`, `graphql`, `decision`, `poppy`, `mcp`, `jira`, `confluence`, `slack` |
| `process:spawn`                                             | `git`                                                                                                                                                   |

### Memory System

`madz` operates on a triple-layer memory architecture that evolves naturally over time:

**Canonical Memories**
Set explicitly by the user, these form the enduring foundation of the system. Stored as individual Markdown files in `memory/context/`, each carries `createdDate` and `updatedDate` metadata in YAML frontmatter. At the start of every session, canonical memories are loaded and appended to the system prompt, ensuring core context, preferences, and personal details remain consistent across interactions. Includes profile, clarifications, and temporal captures.

**Ephemeral Memories**
Captured autonomously by the harness during operation, these record patterns, milestones, emotional tones, and recurring themes. Stored temporarily with automatic expiration via `expiresAt` frontmatter, they act as a living lens — subtly influencing how `madz` approaches future tasks, adapts its tone, and anticipates needs. They are not hardcoded; they evolve organically as the relationship deepens. Cleaned automatically by `expireEphemeralMemories()`.

**Reflections**
A daily cron job (`30 23 * * *`) installed automatically on first onboarding completion. Runs `/reflection` via `--chat` mode, generating a narrative reflection summary from recent session history. The job definition is persisted as `memory/schedules/reflection-daily.json` and registered in the system crontab under the `madz-schedules` block. Reflections are stored as canonical memories in `memory/context/` with `createdDate` and `updatedDate` metadata.

Together, these layers create a system that remembers what matters while naturally adapting to how you work. When you update or delete a canonical memory, follow it with `/new` so the current session reflects the change immediately.

**Memory tool actions:** `create` (new memory), `read` (get by key), `update` (modify by key), `delete` (remove by key), `list` (all memories, optional query filter)

**Cross-session store:** When `agent.memory.enabled` is `true` (the default), the orchestrator uses a durable store backend (`src/agent/storeBackend.js`, a `PersistentStore` writing to `memory/store/store.json` by default) instead of the ephemeral in-memory store, and the `/memories/` path prefix routes through the composite backend. `agent.memory.namespace` selects the namespace mode (`thread`, `assistant`, or `static`), and `agent.memory.readOnlyNamespaces` rejects mutations targeting read-only namespaces.

**Consolidation:** When `memory.consolidation.enabled` is `true`, a `memory-consolidation` cron job (`0 3 * * *` by default) performs mechanical housekeeping on memory context files: it dedupes entries by normalized body, prunes ephemeral memories older than `retentionDays` (90), and promotes recent ones (within `promotionWindowDays`, 7) to canonical memory. It explicitly skips `profile.md` and `reflection.md`, and it does not synthesize, merge semantically, or reinterpret content — promotion is a recency window, not access-frequency analysis. See [CONFIGURATION.md](./CONFIGURATION.md#memory-consolidation).

### Sandbox RTE

Filesystem and network access for built-in tools is constrained by `src/sandbox/`: `pathResolver.js` enforces an allowlist/denylist of paths (negative `!exclude/` rules win, traversal outside allowed roots is blocked), and `urlFilter.js` allows only `http:` and `https:` URLs and applies an optional hostname allowlist (a bare host matches only the scheme's default port; use `host:port` for others). It does not block internal or private addresses on its own; configure an allowlist if you need that.

Skills themselves are `SKILL.md` instruction files interpreted by the agent — they are not spawned into a separate process. There is no per-skill time limit, memory cap, or env-var filter; the container boundary is the isolation boundary. See [THREAT_MODEL.md](docs/THREAT_MODEL.md) for the honest boundary description.

**Cloud sandbox providers:** `sandbox.cloud` opts into remote execution environments — `e2b`, `daytona`, `modal`, `runloop`, `deno`, or `agentcore` — with a configurable TTL (default 3600s), lifecycle scope (`thread`, `assistant`, or `static`), execution timeout (default 120s), injected env vars, and an optional provider template. Credentials come from environment variables only, never from config.

**File transfer:** `sandbox.fileTransfer` configures upload/download between the host and remote sandboxes — a per-transfer size cap (default 10 MB) and default path mappings in each direction. **Module implemented; production wiring pending** — the transfer module (`src/sandbox/fileTransfer.js`) exists but is not yet invoked by the agent runtime.

**Policy hooks:** `sandbox.policyHooks` adds programmatic access control in front of backend file operations. Each entry references a registered hook (`quota`, `contentFilter`, `auditLog`) by name, optionally restricted to a subset of `read`/`readRaw`/`write`/`edit`/`delete` operations. Evaluation is fail-closed: a hook error blocks the operation.

### Telemetry

Optional `@opentelemetry/sdk-node` integration. Configurable exporter (console, OTLP HTTP, OTLP gRPC) and probability sampling.

### Vector Search

Semantic code search using local vector embeddings and SQLite-based KNN retrieval. Enables finding code by meaning rather than exact keyword matches — useful for debugging, refactoring, and feature implementation.

**Architecture:** Source files are chunked into token-bounded segments with configurable overlap, embedded into 384-dimensional vectors via transformers.js (local) or OpenAI, and stored in a sqlite-vec virtual table for cosine-distance KNN search.

**Modules:**

- `src/vector/chunker.js` — Splits source files into token-bounded chunks (default: `tokenBudget` 384, `tokenOverlap` 32)
- `src/vector/embedder.js` — Generates embeddings via `Xenova/all-MiniLM-L6-v2` (local, default) or OpenAI `text-embedding-3-small`
- `src/vector/store.js` — SQLite-backed vector store using `better-sqlite3` + `@photostructure/sqlite-vec`
- `src/vector/indexer.js` — Orchestrates scanning, chunking, embedding, and storage with incremental mtime-based caching

**Tools:**

- `code` — Unified code search/indexing tool behind an `action` discriminator. `action: "search"` queries indexed code semantically; `action: "index"` triggers indexing from conversation (runs incrementally; pass `force: true` to re-index all files). Available to orchestrator and all code-related subagents.

**Configuration** in `config.yaml` under `vector.projects.<name>` — each project defines its own `rootDir`, `dbPath`, chunking parameters, and include/exclude patterns. See `docs/VECTOR_SEARCH.md` for full documentation.

### Cron Scheduler

Recurring job definitions in `config.yaml`. Scheduling is delegated to the system crontab — there is no in-process clock tick loop. Each invocation inherits the current session's memory context and sandbox permissions.

On first onboarding completion, `madz` automatically installs a `reflection-daily` cron job (`30 23 * * *`) into the system crontab. Job definitions are persisted as JSON in `memory/schedules/` and managed under the `madz-schedules` block.

### Web SSH Terminal Relay

The browser-based SSH terminal relay is a standalone service (`src/web/relay.js`) that serves a terminal frontend and relays bytes between a browser terminal (xterm.js) and the container's shell, so the user can drive the container's shell / Ink TUI from a browser. It is completely disconnected from the core agent engine — it does not bootstrap the LLM provider, orchestrator, skills, memory, scheduler, or checkpointer.

The frontend is air-gapped: woodland (a standalone secure HTTP framework) serves the static assets, and the xterm.js assets are bundled locally under `web/vendor/` with no CDN dependency. The WebSocket relay is attached to the underlying http server's `upgrade` event, restricted to the `/ws` route only, with Origin validation as the primary defense against cross-site WebSocket hijacking (CSWSH).

The relay is opt-in via the `WEB_RELAY_ENABLED=true` env var, which maps to `config.webRelay.enabled` through the config loader's schema-driven reverse map. The user specifies the exposed port and does port mapping by config — the Dockerfile does not hardcode EXPOSE.

### Resilience & Fallback

The agent stack is opt-in resilient to transient failures. `agent.resilience.modelRetry` re-dispatches model calls that fail with transient errors (HTTP 429, 5xx, network timeouts, connection resets) with exponential backoff (`backoffFactor` 2, `initialDelayMs` 1000); it never retries 4xx client errors or user aborts. `agent.resilience.toolRetry` retries only the tools named in its `tools` list. The top-level `fallbackModels` section defines an ordered `provider:model` chain walked when the primary model fails with a transient error (408/429/5xx or a network error); `subAgentsFallbackModels` overrides the chain per subagent. All defaults are no-op — an unconfigured config changes nothing. See [CONFIGURATION.md](./CONFIGURATION.md#resilience--fallback).

### Call Limits

The `callLimits` section caps model and tool invocations per run and per thread — runaway protection for long agent loops. When configured, the orchestrator registers the langchain model-call-limit and tool-call-limit middleware. Thread limits only apply when a checkpointer is present, because thread-level counting requires state persisted across runs.

### PII Redaction

`agent.pii` redacts personally identifiable information at the model-call boundary, before any request leaves the process. It is opt-in (default `false`); when enabled, the default detectors redact emails and mask credit-card numbers. Built-in detector types are `email`, `credit_card`, `ip`, `mac_address`, and `url`; custom types take a `pattern` regex. Strategies are `redact`, `mask`, `hash`, or `block`.

### Human-in-the-Loop

`agent.interruptOn` gates individual tools behind a human review step: `true` pauses for review, `false` auto-approves, or a policy object restricts `allowedDecisions` (a subset of `approve`, `edit`, `reject`, `respond`) and customizes the prompt (`description`) and rejection feedback (`rejectionMessage`). `subAgentsInterruptOn` applies per-subagent overrides; an absent key inherits the orchestrator's configuration. Empty by default — no tool is gated. See [CONFIGURATION.md](./CONFIGURATION.md#human-in-the-loop-interrupton).

### Integration Servers

madz can expose its agents through two opt-in protocol surfaces:

- **Consolidated web server** (`webRelay` config, `src/web/sshServer.js`, started when `webRelay.enabled` is true) — one woodland-based HTTP server on one port serving the SSH terminal relay, the sandbox IDE, and — when their route-family toggles are enabled — the AG-UI routes (typed event streams over SSE for AG-UI-compatible frontends, including a LangGraph-protocol stream channel at `POST /agui/stream`; see [WEB_STREAMING.md](./WEB_STREAMING.md)) and the Agent Protocol routes (threads and agent runs, with API-key or JWT (HS256) authentication and `viewer`/`member`/`admin` roles; credentials are modeled in config under `webRelay.agentProtocol.auth` — `apiKey`, `apiKeys`, `jwtSecret` — with `${VAR}` env interpolation for secrets).
- **ACP** (`acp` config, `src/acp/`) — an Agent Client Protocol server exposing madz agents to IDEs and editors, with gates for skills, memory context, and slash commands, and an `editor.autoApprove` switch for tool-call confirmation. Two transports: **stdio** (default — the editor spawns madz locally) and **http** (mounts `POST /acp` as a route family on the consolidated web server — one server, one port; auth required for non-loopback exposure).

### Run Continuation

The run layer (`src/run/`) lets a client disconnect mid-stream and reconnect to the same run. A run manager tracks active runs and buffers their events; an observer fans events out to connected clients, and a reconnect endpoint issues single-use tokens (hashed, 30-second TTL, max 5 attempts) that let a dropped client resume the stream without replaying from the start. See [STREAMING.md](./STREAMING.md).

### Multi-Tenancy Context

Agent runs carry an optional structured context — `userId`, `sessionId`, `featureFlags`, `model`, and `cwd` (all optional) — that flows through the agent stack. Feature flags gate declarative dynamic prompt fragments (`dynamicPrompt` config): a fragment's text is appended to the system message only when the run's context has `featureFlags[<name>] === true`. This lets one deployment serve per-tenant or per-user prompt behavior without forking configuration.

### Webhooks

The `webhooks` config section delivers async subagent lifecycle notifications (`completed`, `failed`, `waiting`) to operator-configured HTTP endpoints, with per-endpoint event subscriptions, HMAC-SHA256 signing (secret resolved from the environment), retry with a per-attempt timeout, and URL validation against the outbound policy at load and delivery time. The delivery module (`src/sandbox/webhookDelivery.js`) is wired into the orchestrator by the webhook lifecycle hook (`src/agent/webhookNotifyMiddleware.js`), which observes async subagent task notifications in the model-call message window and delivers each new outcome fire-and-forget when `webhooks.enabled` is true. Endpoint URLs are validated against the `api.allowlist` outbound policy at orchestrator startup and again at delivery time. **Limitation:** synchronous (inline) subagents complete inside the SDK-internal task tool with no emission point, so only async subagent task outcomes trigger webhooks.
