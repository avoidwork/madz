# Glossary

Shared vocabulary used across the madz documentation. Terms are defined in the context of how madz uses them — not their general meaning.

## Core Architecture

### Orchestrator

The top-level agent that coordinates the whole session. Built by `createDeepAgentsOrchestrator()` in `src/agent/deepAgents.js`. It holds the system prompt, the orchestrator tools, the backends, the subagent definitions, and the middleware stack. It decides when to delegate work to a subagent via the `task` tool.

### Subagent

A specialized agent that the orchestrator delegates to. There are 12 defined in `src/agent/agentDefinitions.js` (coding, search, debug, code-review, research, testing, documentation, security-audit, performance, textEditor, seoAnalyst, translator). Each carries its own tool set and system prompt.

### Deep Agents

The library (`deepagents`) that compiles the agent loop. It supplies the middleware stack (filesystem, subagents, skills, summarization, patch-tool-calls). madz adds its own middleware on top.

### Backend

An abstraction over file I/O. madz uses two from the `deepagents` library:

- **`LocalShellBackend`** — execution-capable; resolves paths against `process.cwd()`. Used as the default (core) backend.
- **`FilesystemBackend`** — read/write only; resolves paths against a fixed `rootDir`. Used for the memory context directory.

### CompositeBackend

A router that combines multiple backends. It routes file operations to different backends based on path prefix (longest match first). madz routes `/memory/context/` to the context backend and everything else to the core backend.

### Checkpointer

Persists LangGraph state between turns. madz uses `SqliteSaver` (default, SQLite-backed) or `MemorySaver` (in-memory, for testing).

### Middleware

Functions that wrap the model call. madz adds `createCodeInterpreterMiddleware()` (from `@langchain/quickjs`), `createTokenBudgetMiddleware()` (when `rateLimit.maxTokensMinute > 0`), `createModelFallbackMiddleware()` (when `fallbackModels` is set), `createHitlMiddleware()` (when `agent.interruptOn` is set), `createDynamicSystemPromptMiddleware()` (when `dynamicPrompt.enabled`), and `createSkillsMiddleware()`. Composition order is **first = outermost, last = innermost**.

### Fallback Chain

An ordered list of `provider:model` entries under the `fallbackModels` config key. When the primary model fails with a retryable error (408, 429, 5xx, or a network error), `modelFallbackMiddleware.js` walks the chain until one succeeds. Client errors (4xx) and aborts are never retried.

### Compiled Graph

A pre-built LangGraph loaded from a file path via the `compiledGraphs` config key, exposed to the orchestrator as a tool. Each entry declares `path`, `name`, and optional `description`, `tools`, and `mode` (`isolated` or `fork`).

### Policy Hook

A sandbox-level interceptor configured under `sandbox.policyHooks`. Each hook has a `name`, a `hook` type (`quota`, `contentFilter`, or `auditLog`), optional `operations` (`read`, `readRaw`, `write`, `edit`, `delete`), and `options`. Hooks fail closed — an error blocks the operation.

### Projection

A named view over agent state channels, rendered in the TUI's PROJECTIONS panel. Built-in projections are `todos`, `reports`, and `sandbox`; additional projections can be registered in config and fall back to a JSON renderer.

## Tools

### ORCHESTRATOR_TOOLS

The allowlist of tools the orchestrator receives. Defined in `src/tools/index.js`. General-purpose tools for communication, context management, and lookup. Domain-specific tools are delegated to subagents.

### TOOL_CLASSIFICATIONS

A map of tool name → array of agent names. A subagent receives a tool when its own name appears in that tool's classification array. There is no `shared` tier.

### Tool Factory

A function that builds a tool instance with runtime options (e.g., `createEmailProvider(config)`). Used where a tool needs configuration that isn't available at module load time.

## Config

### config.yaml

The single source of project configuration, loaded by `src/config/loader.js`. Sensitive values are injected via environment variables.

### DROPPED_KEYS

Container keys stripped from the env-var name when mapping config paths to environment variables. These are `providers`, `credentials`, `ratelimit`, `timeout`, `search`, `sql`, and `nosql`. For example, `providers.openai.credentials.apiKey` → `OPENAI_API_KEY`, and `sql.postgres.host` → `POSTGRES_HOST`.

### syncEnv

Materializes config structure from environment variables. It scans `process.env` for keys matching known config section prefixes and builds any missing structure (objects, arrays) into the raw config. Idempotent — never overrides existing YAML keys.

## Memory

### Canonical Memory

Long-term, user-defined context stored as individual `.md` files in `memory/context/`. Loaded at session start and appended to the system prompt. Includes profile, clarifications, reflections, and temporal captures.

### Ephemeral Memory

Autonomously captured moments (victories, frustrations, insights) with automatic expiration via an `expiresAt` frontmatter field. Cleaned by `expireEphemeralMemories()` at startup.

### Reflection

A daily-generated memory produced by a cron job (`30 23 * * *`) that runs the reflection skill. Stored as canonical memories with `createdDate` and `updatedDate` metadata.

### Consolidation

A scheduled job (`memory-consolidation`, cron `0 3 * * *` by default) that distills recent memories into durable ones, governed by `memory.consolidation` in `config.yaml` (`retentionDays`, `promotionWindowDays`). Implemented in `src/memory/consolidate.js`.

### Persistent Store

A cross-session key-value store backed by a JSON file (default `memory/store/store.json`), implemented in `src/agent/storeBackend.js`. Selected via `agent.memory.storeBackend`.

## Sandbox

### Sandbox

The constraint layer that limits what tools can do. It is **not** an OS-level security boundary — it validates paths and URLs at the tool layer. The former process-sandbox runtime (`runner.js`, `envInjector.js`, `capability.js`, `timeoutHandler.js`) was removed as dead code.

### resolvePath / assertPathAllowed

Path validation in `src/sandbox/pathResolver.js`. `resolvePath` returns `{ allowed, path }`; `assertPathAllowed` wraps it and throws. Used by `src/tools/common.js` for tool-side filesystem scope enforcement.

### filterUrl

URL validation in `src/sandbox/urlFilter.js`. Allows only `http:` and `https:` schemes and, when an allowlist is given, any host not matching it (exact host, `*.wildcard` with at least two labels after the `*.`, optional port, or origin + path prefix; never a string prefix). A bare host entry matches only the request scheme's default port (80/443); use `host:port` for others and an `https://host` entry to pin the scheme. Wildcards never match IP literals. It has no built-in IP or hostname lists, so internal addresses are reachable unless an allowlist excludes them. Used for outbound tool requests.

### api.credentials

Named credential profiles for the `api` tool, under the `api` section of `config.yaml`. A profile names the environment variables that hold its secret (`tokenEnv`, or `usernameEnv` + `passwordEnv`), so tokens never appear in config or in model input. The tool takes a `credential` name; `hosts` limits where it may be sent.

## Vector Search

### vector.projects

Named project configurations under the `vector` section of `config.yaml`. Each defines its own `rootDir`, `dbPath`, and indexing rules. Configurable via `VECTOR_PROJECTS_*` env vars.

### searchMode

The default search mode for the `code` tool's `search` action: `vector` (semantic similarity), `fulltext` (keyword FTS5), or `hybrid` (both, merged via Reciprocal Rank Fusion). Default is `hybrid`.

### RRF (Reciprocal Rank Fusion)

The algorithm that merges vector and full-text search results. Each result's rank is inverted and summed; the highest combined score wins.

## TUI

### Panel

A full-screen view in the TUI. The conversation view is the default; `skills`, `memory`, `settings`, `sessions`, `projects`, `subagents`, `todos`, and `projections` are separate panels toggled via commands.

### File Picker

The `@`-triggered file autocomplete in the input area. Typing `@` opens a fast-glob file list scoped to the active project (or the container root). Owns all keystrokes while open.

### Command Picker

The `/`-triggered command autocomplete in the input area. Typing `/` opens a list of registered commands and skill names. Owns all keystrokes while open.

### Active Project

The currently-selected project directory, set via `/projects`. When set, the file picker and the agent's file operations resolve relative to it instead of the container root.

### VirtualScrollView

The homegrown virtualized scroll container in `src/tui/scrollView.js`. It renders only the visible window of items plus an overscan buffer, using Ink's `useBoxMetrics` to measure rendered item heights. There is no `ink-scroll-view` dependency.

### Streaming Segment

A unit of streamed output. The TUI coalesces incoming `message` and `reasoning` events into ordered segments per message bubble. Coalescing is driven by segment type and grammatical sentence boundaries — not timing.
