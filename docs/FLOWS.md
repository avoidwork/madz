# Code Flows

Call chains and data flows for all primary code paths in the project, excluding the TUI (see [TUI_FLOWS.md](./TUI_FLOWS.md)).

## What This Document Is

This is a reference for **how the code actually runs** — the call chains and data flows behind every primary code path. It is written for anyone who wants to trace a feature from entry point to exit: contributors debugging a subsystem, reviewers checking a change, or curious readers mapping the architecture.

**Who it's for:** Developers who already have a working mental model of madz's subsystems (see [OVERVIEW.md](./OVERVIEW.md) first if you don't). It assumes you know what `loadConfig()`, the orchestrator, and the backends are.

**How to read it:** Each section is a call chain. The `├──` and `└──` characters are tree branches — `├──` means "followed by a sibling step," `└──` means "last step in this branch." An arrow (`→`) means "passes control to" or "calls." Indentation shows nesting: deeper lines are called by the line above them. Read top-to-bottom, following the branch that matches the path you're tracing.

## Table of Contents

- [Application Startup](#application-startup)
- [Config Loading](#config-loading)
- [Telemetry Initialization](#telemetry-initialization)
- [Skill Registry Discovery & Validation](#skill-registry-discovery--validation)
- [Skill Execution Telemetry Boundary](#skill-execution-telemetry-boundary)
- [Tool Configuration Building](#tool-configuration-building)
- [Deep Agents Orchestration Flow](#deep-agents-orchestration-flow)
- [Backend Routing Flow](#backend-routing-flow)
- [Session Creation](#session-creation)
- [Chat Flow (CLI Chat Mode)](#chat-flow-cli-chat-mode)
- [Chat Model Creation](#chat-model-creation)
- [LLM Provider Telemetry Boundary](#llm-provider-telemetry-boundary)
- [Tool Permission Enforcement](#tool-permission-enforcement)
- [Web Tool Execution Flow](#web-tool-execution-flow)
- [Process Tool Execution Flow](#process-tool-execution-flow)
- [Text-to-Speech](#text-to-speech)
- [Image Generation](#image-generation)
- [Clarify](#clarify)
- [Cron Job Execution Flow](#cron-job-execution-flow)
- [Sandbox Validation](#sandbox-validation)
- [Memory Persistence Flow](#memory-persistence-flow)
- [Context Loading](#context-loading)
- [Schedule Manager Lifecycle](#schedule-manager-lifecycle)
- [Cron System](#cron-system)
- [Memory Retention Cleanup](#memory-retention-cleanup)
- [Memory Consolidation](#memory-consolidation)
- [Profile Management](#profile-management)
- [Model Fallback](#model-fallback)
- [Integration Servers](#integration-servers)
- [Run Continuation](#run-continuation)
- [Shutdown Flow](#shutdown-flow)
- [File Dependencies](#file-dependencies)

## Application Startup

**Entry:** `index.js`

```
index.js (main)
├── yargs parse → { mode, session, indexCode, message }
├── config = loadConfig()
│   └── [see Config Loading]
├── if config.telemetry.enabled:            // BEFORE the fallible subsystems
│   ├── initTelemetry(config.telemetry)     // so bootstrap failures are traced
│   ├── tracer = getTracer()
│   └── shutdownFn = shutdownTelemetry
│       // failure is caught and logged; bootstrap continues (graceful degradation)
├── writeEnvCron(process.cwd()) → dumps process.env to .env.cron (for cron-fired processes)
├── if config.schedules.syncOnInit !== false:
│   └── Cron.sync(schedulesDir) → reconciles memory/schedules/*.json with system crontab
│       └── _ensureReflectionJob() seeds reflection-daily.json if missing
├── ensureSessionsDir(config.cwd + "/memory/sessions/")
├── ensureToolsDir(config.cwd + "/memory/tools/")
├── if !(await hasProfile()):
│   └── onboardingInstance = createOnboarding(ATTRIBUTES, { onSave })
├── registry = new SkillRegistry(); ensureSkillsDir(); registry.discover()
│   └── [see Skill Registry Discovery & Validation]
├── { readMemoryFile, loadContext, expireEphemeralMemories } from "./src/memory/index.js"
├── initGC({ idleTimeoutMs, maxGcPerHour, onIdle }) → V8 GC idle manager (if enabled)
├── { createSession, SessionStateManager, saveSession, handleShutdown, registerShutdownHandler }
│   └── from "./src/session/index.js"
├── scheduleManager = ScheduleManager.loadFromDisk(config.cwd + "/" + schedulesDir)
│   └── [see Schedule Manager Lifecycle]
├── providerName = Object.keys(config.providers)[0] || "openai"
├── { state: initialState } = createSession({ provider: providerName })
│   └── [see Session Creation]
├── sessionState = new SessionStateManager(initialState)
├── queueMicrotask → expireEphemeralMemories(cwd + "/" + contextDir)  (non-blocking)
├── ensureCheckpointsDir(checkpointsDir)
├── checkpointer = createCheckpointer(config) → SqliteSaver | MemorySaver
├── agent = createDeepAgentsOrchestrator(checkpointer)
│   └── [see Deep Agents Orchestration Flow]
├── sessionConfig = { configurable: { thread_id: sessionState.getSessionId() } }
├── runShutdown = () => { gcManager.stop(); shutdownFn() }
├── registerShutdownHandler(runShutdown)
├── isMain = process.argv[1] === fileURLToPath(import.meta.url)
├── if isMain:
│   ├── if --index-code:
│   │   ├── config = loadConfig(); initTelemetry(config.telemetry) BEFORE indexing
│   │   └── runIndexCode() → agent.index root span → indexProjects() → process.exit(code)
│   ├── mode = --mode flag ("chat" default | "interactive")
│   ├── if mode === "chat":
│   │   ├── message = first non-flag argv arg (default "Hello")
│   │   ├── handleConversation(message, chatSessionId) → [see Chat Flow (CLI Chat Mode)]
│   │   └── runShutdown() + flushLogger() + process.exit(0)
│   └── else (interactive):
│       ├── { render } = import("ink")
│       ├── App = import("./src/tui/app.js").default
│       └── render(<App config registry sessionState dispatchProvider scheduleManager
│   │                    appInfo onboarding onSaveSession gcManager gcTrigger
│   │                    checkpointer />)
│           └── onExit: handleShutdown({ onShutdown }) + flushLogger() + exit
└── export: config, sessionState, registry, tracer, dispatchProvider,
            handleConversation, handleShutdown, scheduleManager,
            setConfigValue, loadContext, readMemoryFile
```

## Config Loading

**Entry:** `src/config/loader.js` → `loadConfig()`

```
loadConfig()
├── if cachedConfig → return cachedConfig
├── raw = ConfigSchema.parse({})  (defaults from src/config/config.js, composed from schemas/)
├── if config.yaml exists:
│   ├── fileContent = readFileSync(config.yaml, "utf-8")
│   ├── parsed = yaml.load(fileContent)
│   └── raw = deepMerge({}, { ...ConfigSchema.parse({}), ...parsed })
│       └── Recursively merges object properties from source → target
├── syncEnv(raw, KNOWN_SECTIONS)
│   └── Materializes config structure from env vars for paths absent from config.yaml
├── resolved = _resolveEnvRecursively(raw, [])
│   └── Walks config tree; for each leaf:
│       ├── DROPPED_KEYS = ["providers", "credentials", "ratelimit", "timeout",
│       │                   "search", "sql", "nosql"]
│       ├── envKey = pathSegments (minus dropped) → UPPER_SNAKE_CASE → join("_")
│       ├── envValue = process.env[envKey]
│       └── if envValue exists:
│           ├── parse to boolean / number / string
│           ├── else if value matches ${VAR} legacy pattern:
│           │   └── resolve process.env[legacy]
│           └── else: keep original value
├── config = validateConfig(resolved) → ConfigSchema.parse(resolved)
├── config.cwd = process.cwd()
└── cachedConfig = config; _setResolvedConfig(config); return config
```

### Runtime Mutation

```
setConfigValue(config, dotPath, valueStr)
├── applyDotPathMutation(config, dotPath, valueStr)  (src/config/patch.js)
│   ├── clone = JSON.parse(JSON.stringify(config))
│   ├── split dotPath by "/" → assignPath(clone, segments, value)
│   ├── validate against ConfigSchema
│   └── restore from validated clone
├── saveConfig(config)
│   ├── writeFileSync(config.yaml, yaml.dump(config))
│   └── mkdirSync(dirname) if needed
└── return true
```

## Telemetry Initialization

**Entry:** `src/telemetry/provider.js` → `initTelemetry(), getTracer(), shutdownTelemetry()`

```
initTelemetry(teleconfig)
├── if !teleconfig.enabled → return null
├── if sdk already running → return sdk (idempotent)
├── parsed = TelemetrySchema.parse(teleconfig)
├── buildExporters(parsed.exporter):
│   ├── protocol === "console" → LogSpanExporter (writes redacted span summaries to the pino logger)
│   ├── protocol === "grpc" → OTLPTraceExporter + OTLPMetricExporter (url: endpoint)
│   └── protocol === "http" → OTLPTraceExporter + OTLPMetricExporter (url: <base>/v1/traces, <base>/v1/metrics)
├── spanProcessor = BatchSpanProcessor({ exporter: spanExporter })
├── redactingProcessor = RedactingSpanProcessor(spanProcessor)  // PII-redacts every exported span (AGENTS.md §1.2)
├── NodeSDK config:
│   ├── sampler: loadSampler(parsed)  // ParentBased + TraceIdRatio, default ratio 1.0
│   ├── spanProcessors: [redactingProcessor]
│   ├── metricReaders: [PeriodicExportingMetricReader] when a metric exporter exists
│   ├── logRecordProcessors: []  // explicit — prevents the OTLP logs fallthrough to an unconfigured endpoint
│   ├── serviceName: "madz-harness"
│   ├── resourceAttributes: { "service.name": "madz-harness" }
│   └── instrumentations: [getNodeAutoInstrumentations()]
└── await sdk.start()

getTracer()
└── return api.trace.getTracer("madz-harness")

shutdownTelemetry()
└── SDK.shutdown() -- gracefully flushes pending spans
```

## Skill Registry Discovery & Validation

**Entry:** `index.js` → `registry.discover()`

```
registry.discover(scope = defaultScope, options = {})
├── defaultScope = config.sandbox.skillScanPaths  (default: [".skills/", "skills/"])
├── discovered = discoverSkills(scope, options)
│   └── for each directory entry in scope:
│       ├── stat → skip if not directory
│       └── read SKILL.md → extractFrontmatter (YAML: name, description, license,
│           compatibility, metadata, disabled)
│           └── bundled skills (.skills/) always win a name clash with user skills (any scan order)
├── for each skill in discovered:
│   ├── { skip, errors, warnings } = validateSkillSchema(skill.metadata, dirName)  (skip => not registered)
│   │   └── validateSkillName (1-64 chars, lowercase alphanumeric + hyphens),
│   │       validateSkillDescription (1-1024), validateOptionalFields
│   └── #skills.set(name, { path, name, metadata, validated: true, errors, warnings, disabled })
└── return results: [{ name, errors[], warnings[] }] for each discovered skill
```

## Skill Execution Telemetry Boundary

**Entry:** `src/tools/skills/index.js` → `skillImpl(input, options)`

```
skillImpl({ name }, { registry })
├── guard clauses return early WITHOUT opening a span:
│   ├── registry missing / not a function → { error: "Skill registry is unavailable." }
│   ├── registry.get(name) falsy          → { error: `Skill "<name>" not found.` }
│   └── skill.disabled                    → { error: `Skill "<name>" is disabled.` }
├── startedAt = Date.now()
├── { result, name, attributes } = await withSkillExecutionSpan({ skillName: name, fn })
│   ├── handle = instrumentSkillExecution({ skillName })
│   │   └── tracer.startSpan(`skill:<name>`, { kind: SpanKind.INTERNAL, attributes })
│   │       └── attributes: mz.skill.name, mz.skill.status, mz.skill.exit_code
│   ├── context.with(trace.setSpan(context.active(), handle.span), fn)
│   │   └── fn loads the SKILL.md body and enumerates scripts/ references/ assets/
│   └── on settle: handle.end(OK | ERROR); failures recordException and re-throw
├── skillDurationHistogram.record(Date.now() - startedAt)
│   └── gen_ai.server.request.duration (ms)
└── return result.result   // unwrapped — callers get the tool's own payload
```

`skillDurationHistogram` is created once at module load so every call records against the same instrument.

## Tool Configuration Building

**Entry:** `src/agent/deepAgents.js` → `buildToolConfig(options)` (defined in `src/tools/index.js`)

```
buildToolConfig({ permissions, allowedPaths, maxReadSize, registry, sessionsDir,
                  safety, timeout, memoryLimit, contextDir, ephemeralTtlDays,
                  ephemeralMaxEntries, config })
├── enabledSet = new Set(permissions)
├── runtimeOptions = { allowedPaths, maxReadSize, registry, safety, timeout, memoryLimit,
│   │   searchExaApiKey, searchFirecrawlApiKey, searchTavilyApiKey, searchParallelApiKey,
│   │   searchSearxngUrl, searchBingApiKey, searchCustomConfig, falApiKey, openaiApiKey, ... }
├── for each [toolName, requiredPerms] in TOOL_PERMISSIONS:
│   ├── hasAllPerms = requiredPerms.every(perm => enabledSet.has(perm))
│   ├── switch toolName:
│   │   ├── clarify | sampling | process → always create (no perms gate)
│   │   ├── web → if hasAllPerms && any search backend configured
│   │   ├── image → if hasAllPerms
│   │   ├── audio → if hasAllPerms (speak gated on openaiApiKey at runtime)
│   │   ├── pptx | skill → if hasAllPerms (create gated on filesystem:write at runtime)
│   │   ├── api → if hasAllPerms, via createApiTool(config?.api, { allowedPaths })
│   │   ├── graphql | json | yaml | data | webhook → if hasAllPerms, plain instance
│   │   └── default: → if requiredPerms.length === 0 || hasAllPerms
│   └── tools.push(TOOLS[toolName])
└── return tools[]
```

### Tool Factory Pattern

Tools are exported as ready LangChain `tool()` instances from `src/tools/index.js`. Each tool file exports:

1. **Core impl function** (e.g., `agentsImpl(input, options)`)
2. **Tool definition** (`tool(impl, { name, description, schema })`), exported directly under the tool name (e.g. `export const git = tool(...)`)

A factory (`create*Tool()`) is used only where runtime options must be injected at build time — e.g. `createApiTool(config?.api, { allowedPaths })` for the `api` tool, or `createEmailProvider(config)` for email providers. Tools that need no such injection are plain instances, not factories.

### Orchestrator vs Subagent Tool Sets

```
allTools = buildToolConfig(...)
├── orchestratorTools = allTools.filter(t => ORCHESTRATOR_TOOLS.includes(t.name))
│   └── ORCHESTRATOR_TOOLS: clarify, cronJob, date, memory, process, session,
│       web, agents, sampling, skill,
│       code, getConfig, image
└── per subagent: getToolsForAgentTypes([agentName], TOOLS)
    └── TOOL_CLASSIFICATIONS[toolName] is an array of agent names;
        a tool is included when the agent's name appears in that array
```

Filesystem tools (`ls`, `read_file`, `write_file`, `edit_file`, `glob`, `grep`, `execute`) and the `task` delegation tool are supplied by the `deepagents` library middleware, not by `buildToolConfig()`.

## Deep Agents Orchestration Flow

**Entry:** `src/agent/deepAgents.js` → `createDeepAgentsOrchestrator(checkpointer)`

```
createDeepAgentsOrchestrator(checkpointer)
├── config = loadConfig(); systemPrompt = await loadSystemPrompt()
├── append AGENTS.md (config.cwd + "/AGENTS.md") to systemPrompt
│   └── avoids deepagents MemoryMiddleware injecting its own memory guidelines
├── skillRegistry = new SkillRegistry(); await discover(); skillPaths = getSkillPaths()
├── model = createChatModel(providerConfig)
├── email provider config validation (non-blocking, if config.email.provider.type)
├── registerHarnessProfile(`${providerName}:${model}`, excludedTools: execute, grep, ls)
├── allTools = buildToolConfig(buildOptions)
├── orchestratorTools = allTools filtered to ORCHESTRATOR_TOOLS
├── coreBackend = createCoreBackend()      // LocalShellBackend, cwd, virtualMode: false
├── contextBackend = createContextBackend() // FilesystemBackend, memory/context/
├── contextRoute = "/" + config.memory.contextDir  → "/memory/context/"
├── subagentDefinitions = createSubagentDefinitions(allTools, model, skillRegistry, config)
│   └── for each of the 12 agent definitions (agentDefinitions.js):
│       ├── tools = getToolsForAgentTypes([agentName], TOOLS) → mapped to instances
│       ├── skills = skillRegistry.getSkillPathsForAgent(name) (metadata.agent / skillAgentMap)
│       └── model = per-agent temperature clone when config.subAgentsTemperature[name] set
├── tokenBudgetMiddleware = createTokenBudgetMiddleware({ maxTokensMinute, model, maxTokens,
│   │   encoding })  → null when maxTokensMinute unset; registered LAST (innermost)
└── createDeepAgent({
    ├── model, tools: orchestratorTools, systemPrompt
    ├── store: new InMemoryStore()
    ├── backend: CompositeBackend(coreBackend, { [contextRoute]: contextBackend })
    ├── subagents: subagentDefinitions
    ├── skills: skillPaths (if any)
    ├── checkpointer (if provided)
    ├── middleware: [createCodeInterpreterMiddleware(), ...(tokenBudgetMiddleware ? [...] : [])]
    │   └── deepagents adds its own stack: filesystem, subagents, skills,
    │       summarization, patch-tool-calls
    └── streamTransformers: [() => createTurnTransformer()]
    })

Invocation (index.js callProvider):
├── agent.stream({ messages }, { thread_id, isNewThread, maxTokens, recursionLimit,
│   │   streamMode: ["messages", "tools"], subgraphs: true })
├── for each [namespace, mode, payload]:
│   ├── mode "messages" → text chunks → streamingCallback({ type: "message" })
│   │   ├── reasoning_content / reasoning additional_kwargs → { type: "reasoning" }
│   │   └── content blocks of type "reasoning" → { type: "reasoning" }
│   └── mode "tools" → on_tool_start / on_tool_end → streamingCallback
└── returns { provider, content, reasoning }
```

## Backend Routing Flow

**Entry:** `src/agent/coreBackend.js`, `src/agent/contextBackend.js` → `CompositeBackend`

The `CompositeBackend` routes file operations to different backends based on path prefix matching.

```
CompositeBackend routing:
├── Constructor:
│   ├── defaultBackend: coreBackend (LocalShellBackend, process.cwd(), virtualMode: false,
│   │   │   inheritEnv: true)
│   └── routes: {
│       │   "/memory/context/": contextBackend (FilesystemBackend, memory/context/,
│       │       virtualMode: false)
│       }
├── sortedRoutes = Object.entries(routes).sort(longest prefix first)
├── for an operation on path P:
│   ├── find first route prefix matching P
│   ├── strip matching prefix → delegate to that backend (prefix re-added on results)
│   └── no match → defaultBackend
└── FilesystemBackend security: O_NOFOLLOW on file I/O where supported
```

## Session Creation

**Entry:** `index.js` → `createSession({ provider })`

```
createSession(config = {})
├── sessionId = randomUUID()
└── return {
    sessionId,
    state: {
    │   provider: config.provider || "openai",
    │   conversation: [],
    │   contextWindow: config.contextWindow || 20,
    │   skills: config.skills || [],
    │   sessionId,
    │   },
    createdAt: ISODate,
    updatedAt: ISODate,
    }

sessionState = new SessionStateManager(initialState)
├── addExchange({ role, content, reasoningContent? })
├── getConversation() / getSessionId() / getState()
└── setContextWindow(n)
```

## Chat Flow (CLI Chat Mode)

**Entry:** `index.js` → `handleConversation(message, sessionId)`

```
handleConversation(message, sessionId = "")
├── if sessionId:
│   └── { conversation } = loadSession(cwd + "/memory/sessions/", 20)
│       └── conversation.forEach(msg → sessionState.addExchange(msg))
├── response = await callProvider(null, null, message, chunk → stdout.write(chunk.text))
│   ├── config = { thread_id: sessionId, isNewThread: conversation.length === 0 }
│   ├── runAgent(input, threadExtras, streamingCallback, signal)
│   │   ├── turnSpan = getSpanTracer().startSpan("agent.turn", { kind: SpanKind.INTERNAL })
│   │   │   └── attributes: { "mz.turn.provider": providerName }
│   │   │       // getSpanTracer() falls back to the no-op tracer when telemetry
│   │   │       // is disabled, so spans are inert rather than throwing on null
│   │   ├── context.with(trace.setSpan(context.active(), turnSpan), async () => {
│   │   │   ├── agent.stream(input, config)   ← [see Deep Agents Orchestration Flow]
│   │   │   │   // LLM spans, skill spans, and auto-instrumented HTTP spans
│   │   │   │   // nest under turnSpan instead of being orphans
│   │   │   ├── collect content + reasoning from message chunks
│   │   │   ├── turnSpan.setStatus(OK) on success, recordException + ERROR on failure
│   │   │   └── finally turnSpan.end() — the result is returned unchanged
│   │   └── return { provider: providerName, content, reasoning, tokens: { input: 0, output: 0 } }
├── sessionState.addExchange({ role: "user", content: message })
├── sessionState.addExchange({ role: "assistant", content, reasoningContent })
├── saveSession("memory/sessions/", conversation, sessionId)
│   └── [see Memory Persistence Flow]
└── return response
```

## Chat Model Creation

**Entry:** `src/provider/openai.js` → `createChatModel(config)`

```
createChatModel(config)
└── new ChatOpenAI({
    ├── model: config.model
    ├── temperature: config.temperature
    ├── maxTokens: config.maxTokens
    ├── apiKey: config.credentials.apiKey
    ├── streaming: config.streaming !== false
    ├── configuration: { baseURL: config.base_url }
    ├── maxRetries / maxConcurrency (from config.rateLimit, when set)
    └── reasoning: { effort } (when config.reasoning set)
    })
```

`createChatModel()` deliberately does not patch `invoke`/`stream` on the instance — `ChatOpenAI.bindTools()` constructs a new object and would orphan such patches. `rateLimit.maxTokensMinute` enforcement lives in `createTokenBudgetMiddleware()` (`src/provider/tokenBudgetMiddleware.js`), registered on `createDeepAgent`.

## LLM Provider Telemetry Boundary

**Entry:** `src/provider/openai.js` → `createInstrumentedChatModel(config)`

```
createInstrumentedChatModel(config)
├── model = createChatModel(config)   ← [see Chat Model Creation]
└── wrap model.invoke so each call runs inside a create-and-hold span:
    ├── handle = instrumentLlmCall({ provider, model })
    │   └── tracer.startSpan("llm.call", { kind: SpanKind.CLIENT, attributes })
    │       └── attributes: gen_ai.provider.name, gen_ai.request.model,
    │           gen_ai.usage.input_tokens, gen_ai.usage.output_tokens
    │           (PII-redacted via redactAttributes before attachment)
    ├── context.with(trace.setSpan(context.active(), handle.span), fn)
    │   └── the span nests under the ambient parent (the agent.turn root)
    ├── on settle: handle.end(SpanStatusCode.OK | SpanStatusCode.ERROR)
    │   └── failures also call span.recordException(err) and re-throw unchanged
    └── unwrap the envelope: callers of invoke receive the model's AIMessage
```

`createDeepAgent` builds the orchestrator and every per-agent override model through `createInstrumentedChatModel`, so this is the single LLM provider boundary. Token usage is recorded separately by `createTokenBudgetMiddleware()` against the `gen_ai.client.token.usage` counter, using the same `usage` object it reconciles the budget from.

## Tool Permission Enforcement

```
TOOL_PERMISSIONS (src/tools/index.js) — tool registers only when ALL required perms enabled:
├── clarify → [] (always registered)
├── sampling → ["filesystem:write"] (always registered — switch exempt)
├── process → ["filesystem:exec", "process:spawn"] (always registered — switch exempt)
├── cronJob → "network:outbound"
├── date → [] (always)
├── image → "filesystem:read" + "network:outbound"
├── agents | session | code | json | yaml | getConfig
│   → "filesystem:read"
├── memory | spreadsheet | webhook → "filesystem:read" + "filesystem:write"
├── web → "network:outbound" + search backend configured
├── docx | pptx | xlsx | skill → "filesystem:read"
│   (pptx and skill gate their create action on "filesystem:write" at runtime)
├── email | calendar | api | graphql | dns → "network:outbound"
├── code → "filesystem:read" + "filesystem:write"
├── audio → "filesystem:read" + "network:outbound"
│   (speak gated on openaiApiKey at runtime)
└── pdf → "filesystem:read" + "filesystem:write" + "network:outbound"
```

### Search Backend Detection

```
web registers when network:outbound is enabled:
└── DuckDuckGo is the always-available keyless fallback engine, so the
    search action is always registered. Other backends are selected at
    runtime when their config is present:
    ├── searchExaApiKey || searchFirecrawlApiKey || searchTavilyApiKey ||
    │   searchParallelApiKey || searchSearxngUrl || searchBingApiKey ||
    │   (searchCustomConfig.url && searchCustomConfig.apiKey !== undefined)
```

## Web Tool Execution Flow

**Entry:** `src/tools/web/index.js`

```
web (action: search):
└── search engine selection (priority order):
    ├── CUSTOM_SEARCH_URL (+apiKey) → custom endpoint
    ├── BING_API_KEY → bing search
    ├── SEARXNG_URL → searxng instance
    ├── Google (HTML scrape, no key)
    └── DuckDuckGo (default, no key)

web (action: browse):
└── browser action dispatch (navigate, click, type, fill, press, screenshot,
    extract, waitFor, evaluate, close):
    ├── resolveSession → reuse a live sessionId or launch a fresh browser
    ├── guardRequests → check every page request against browser.allowlist
    └── runAction → execute the action against the open page
```

## Process Tool Execution Flow

**Entry:** `src/tools/process/index.js`

```
process tool (actions on a tracked-process Map):
├── start → spawn(command), background mode; trackProcess → { pid, child, status, startTime }
├── list → entries with status + uptime
├── log → collected stdout/stderr for pid
├── wait → await child exit for pid
├── kill → SIGTERM → 5s grace → SIGKILL
├── write → child.stdin.write(data)
├── pause → SIGSTOP
└── resume → SIGCONT
```

## Text-to-Speech

**Entry:** `src/tools/audio/speak.js`

```
audio (action: speak):
├── validate OPENAI_API_KEY exists
├── validate voice ∈ {alloy, echo, fable, onyx, nova, shimmer}
├── POST https://api.openai.com/v1/audio/speech (15s AbortController timeout)
│   ├── model: "tts-1" | "tts-1-hd"
│   ├── input: text
│   ├── voice
│   └── speed: clamped 0.25–4.0
├── write MP3 bytes to ~/voice-memos/{timestamp}_{voice}.mp3
└── return { path, status: "complete" }
```

## Image Generation

**Entry:** `src/tools/image/index.js`

```
image tool:
├── dispatch on action (read | resize | metadata | convert | generate)
├── schema: flat object with action enum + superRefine per-action validation
│   (path required for read/metadata; path+output+dimension for resize;
│    path+output+format for convert; prompt for generate)
├── read → validate path, read file, downscale to config image.maxDimension, return image_url block
├── resize → resize to target width/height or max dimension, preserve aspect ratio
├── metadata → return image metadata via sharp
├── convert → convert to target format (png/jpeg/webp/etc.)
└── generate → validate FAL_API_KEY exists (resolved server-side, never passed by the model),
    POST https://queue.fal.run/fal-ai/flux/klein, return { ok, imageUrl?, error? }
```

## Clarify

**Entry:** `src/tools/clarify/index.js`

```
clarify tool (always registered, no permissions):
├── normalizeChoices() → strip model-added numbers, trim, drop empties
├── interrupt({ question, choices }) → graph pauses; TUI shows the numbered prompt
├── on resume LangGraph re-runs the node, so side effects happen AFTER interrupt()
├── resolveChoice() → a reply of "2", "2." or "2)" becomes choices[1] (original kept as `raw`)
├── append { question, options, answer } to memory/tools/clarifications.md
│   (appendFile, newlines flattened, best-effort: a logging failure never blocks the answer)
└── return { ok, answered, question, choices?, answer, raw?, source }

TUI (src/tui/conversationArea.js):
├── "clarify" event → show prompt, set pendingClarifyRef
├── next input → recorded in session state, routed to resumeProvider (Command({ resume }))
├── Esc and /new clear pendingClarifyRef (the paused question is abandoned)
└── handleChat and resumeClarify share runTurn(); an interrupted turn records no assistant exchange
```

## Cron Job Execution Flow

**Entry:** `src/tools/cron/index.js` → `cronJobImpl(input, options)`

```
cronJob tool (actions: create, list, update, pause, resume, run, remove):
├── create → validate name + cron + (skill | command)
│   ├── isValidCron() → 5-6 fields
│   ├── derivedCommand = command || `cd <cwd> && node index.js --message "Run the <skill> skill..."`
│   ├── saveJob() → memory/schedules/<name>.json
│   └── Cron.add({ name, cron, command }) → system crontab
├── run → runJob(job, schedulesDir)
│   ├── if !job.enabled → "Job is paused"
│   ├── scriptPath = findSkillScript(job.skill)
│   │   └── search .skills/ then skills/ for scripts/run.{sh,py,js,bash} or run.{sh,py,js,bash}
│   ├── if !scriptPath → error "no discoverable script"
│   └── runScript(scriptPath, [], { timeout: 30000 })
│       └── spawn + collect stdout/stderr + SIGTERM on timeout
│       └── update job.lastRun / updatedAt, saveJob()
├── pause / resume → toggle job.enabled, saveJob()
├── update → patch cron/skill/command/input, saveJob(), Cron.add replacement
└── remove → unlink job file + Cron.remove(name)
```

## Sandbox Validation

**Entry:** `src/sandbox/pathResolver.js` → `resolvePath()` / `assertPathAllowed()`; `src/sandbox/urlFilter.js` → `filterUrl()`

The sandbox module retains only the two modules with a live production call path: `src/tools/common.js` uses `resolvePath()` for tool-side filesystem scope enforcement, and the `api`, `graphql`, `decision` tools and the `web` tool's `browse` action call `filterUrl()` directly for outbound URL validation (http/https only, hostname allowlist).

The former process-sandbox runtime — `runner.js`, `envInjector.js`, `capability.js`, `timeoutHandler.js`, `index.js` — was removed as dead code. It had **no production call path**: `index.js` `invokeSkill()` was a placeholder that resolved permissions and returned a stub, and `ScheduleManager.runNow()` only invokes a sandbox injected by the caller (nothing injects one). Skills now execute via the Deep Agents skill system; scheduled skills execute via the system crontab — see [Cron System](#cron-system).

## Memory Persistence Flow

**Entry:** `src/memory/writer.js` → `writeMemoryFile(subdirectory, title, frontmatter, body)`

```
writeMemoryFile(subdirectory, title, frontmatter, body = "")
├── directory = join(config.cwd, subdirectory)
├── await mkdir(directory, recursive)
├── timestamp = new Date().toISOString().replace(/[:.]/g, "-")
├── slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
│   └── filename = `${timestamp}-${slug || "entry"}.md`
├── filepath = join(directory, filename)
└── await writeFile(filepath, [
       "---",
       `title: "${escapeYamlString(title)}"`,
       `timestamp: "${escapeYamlString(timestamp)}"`,
       ...Object.entries(frontmatter) → typed lines (null → `key:`, string → quoted,
           boolean/number → raw, other → JSON.stringify),
       "---",
       "",
       body,
       "",
    ].join("\n"))
└── return filepath
```

### Frontmatter Parsing

```
parseFrontmatter(content)
├── match /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/
│   ├── match[1] → yaml.load() → frontmatter (parse failure → {})
│   └── match[2] → body content
└── return { frontmatter, content: body.trim() }

readMemoryFile(filepath)
├── if !exists → null
├── content = await readFile(filepath, "utf-8")
└── return { frontmatter, content, path }
```

## Context Loading

**Entry:** `src/memory/context.js` → `loadContext(contextDir = "memory/context/", limit = 10)`

```
loadContext(contextDir, limit)
├── files = readdir(fullPath).filter(.md)
├── persistent files: read + parseFrontmatter → { frontmatter, body, timestamp }
├── ephemeral files: same, with ephemeral metadata handling
├── profile: loadAndFormatProfile() → profile context block
├── sort by timestamp (descending)
├── recent = sorted.slice(0, limit)
└── recent.map(entry → `\n[Context: ${title}]\n${body.trim()}`).join("\n")
```

## Schedule Manager Lifecycle

**Entry:** `src/scheduler/scheduler.js` → `ScheduleManager`

The ScheduleManager is a CRUD class. Scheduling is delegated to the system crontab — there is no in-process clock tick loop.

```
ScheduleManager.loadFromDisk(schedulesDir, deps = {})
├── readdir(schedulesDir) → *.json files
├── skip jobs with enabled === false
├── skip jobs missing name/cron or both skill and command
└── new ScheduleManager() + register(entries)

scheduleManager.register(entries = [])
├── results = []
└── for each entry in entries:
    ├── if !entry.name || !entry.cron || (!entry.skill && !entry.command):
    │   └── results.push({ name, error: "Missing required fields" })
    └── #scheduleEntry.set(entry.name,
            { ...entry, paused: false, lastRun: null, input: {}, contextFile: "" })
└── return results

scheduleManager.list() → [{ ...entry }]
scheduleManager.pause(name) → entry.paused = true
scheduleManager.resume(name) → entry.paused = false

(There is no `runNow`: jobs are run on demand by the `cronJob` tool's `run` action, and on schedule by crond.)
```

## Cron System

**Entry:** `src/scheduler/cron.js` → `Cron` object with static methods

The Cron module manages entries in the user's system crontab using `# --- BEGIN madz-schedules ---` / `# --- END madz-schedules ---` block delimiters.

```
Cron.isAvailable()
├── execSync("which crontab") → { available: true }
└── catch → { available: false, error }

(all mutating methods run through an in-process promise-chain mutex; cross-process races remain)

Cron._readCrontab()
├── exec("crontab -l") → crontab content
├── stderr/message "no crontab for <user>" → return ""
└── any other failure → throw (callers abort without writing)

Cron._splitBlock(crontab)
└── BEGIN without END, END without BEGIN, nested BEGIN → throw (callers abort without writing)

Cron.add({ name, cron, command })
├── current = _loadState() (read + split; errors → { added: false, error })
├── an entry with the same name is replaced
├── newEntry = `<cron>  <command>  # madz-schedule: <name>`
├── between BEGIN/END markers → insert newEntry
├── write via `crontab -` (skipped when unchanged)
└── return { added: true }

Cron.remove(name)
├── current = _readCrontab()
├── filter out entry with matching name
├── write via `crontab -` (skipped when unchanged)
└── return { removed: true }

Cron.sync(schedulesDir)
├── isAvailable() → bail with error if crontab missing
├── _ensureReflectionJob(schedulesDir) → seed reflection-daily.json if absent
├── _readJobsFromDisk() → desired jobs (invalid names/cron/commands skipped with a warning;
│   duplicate names: first file wins)
├── _loadState() → current entries (read/split errors → error field, no write)
├── diff prepared crontab lines vs current → added / removed / updated / skipped
└── replace the madz-schedules block via `crontab -` (skipped when nothing changed)

prepareCrontabCommand(command, logPath?)
└── `. <cwd>/.env.cron 2>/dev/null || true && export MADZ_CRON=1 && <command>`
    ├── cron-fired processes source .env.cron (written at boot by writeEnvCron())
    ├── MADZ_CRON=1 makes writeEnvCron() leave .env.cron alone in cron-started processes
    ├── with a log path the command becomes `( <command> ) >> '<logPath>' 2>&1`
    └── commands containing CR/LF/NUL throw; `%` is escaped; cwd/env path are shell-quoted when needed
```

### Reflection Job

```
reflection-daily (seeded by Cron._ensureReflectionJob at startup sync)
├── cron: "30 23 * * *"
├── command: `cd <cwd> && node index.js --message "Run the reflection skill"`
├── persisted: memory/schedules/reflection-daily.json
└── installed into system crontab by Cron.sync()
```

## Memory Retention Cleanup

**Entry:** `src/memory/retention.js` → `cleanRetainedMemory(), enforceMaxEntries()`

Both functions are exported and tested but are **not wired into the shutdown path** — `index.js` `runShutdown()` stops the GC manager and flushes telemetry only.

```
cleanRetainedMemory(directory, retentionDays = 90)
├── cutoff = Date.now() - retentionDays * 86400000
├── for each .md file:
│   └── if stat.mtimeMs < cutoff → unlink(filepath), removed++
└── return removed

enforceMaxEntries(directory, maxEntries = 1000)
├── files = readdir(fullPath).filter(.md) → { name, mtime }
├── sort by mtime ascending
├── if files.length > maxEntries:
│   └── for i in 0..excess → unlink(files[i])
└── return removed
```

## Memory Consolidation

**Entry:** `src/memory/consolidate.js` → `consolidateMemories()`

Driven by the `memory-consolidation` cron job when `memory.consolidation.enabled` is `true` (default `false`).

```
consolidateMemories(options)
├── scan memory/context/ for .md files with ephemeral frontmatter
├── prune: remove ephemeral files older than retentionDays (default 90)
├── promote: ephemeral files within promotionWindowDays (default 7) → canonical memory
└── return { pruned, promoted }

Cron job (memory-consolidation):
├── cron: config.memory.consolidation.cron (default "0 3 * * *")
└── installed into the system crontab by Cron.sync() like any other job
```

## Profile Management

**Entry:** `src/memory/profile.js` → `loadProfile(), saveProfile(), hasProfile(), formatProfileContext(), processOnboardingInput(), getAttribute(), sanitizeProfileData()`

```
loadProfile(profilePath)          (async)
├── read profile.md → parseFrontmatter → body "key: value" lines → data
├── if no known attribute keys present → null
└── return { data, fullContext: formatProfileContext(data) }

saveProfile(profileData, profilePath)   (async)
├── sanitizeProfileData(data) → only known attribute keys
└── writeFileSync(profilePath, frontmatter + body)

hasProfile(profilePath)          (async) → boolean
formatProfileContext(profileData) → "key: value" lines for each ATTRIBUTES entry
processOnboardingInput(input) → validate against control patterns (skip/cancel/exit) + attributes
getAttribute(index) → ATTRIBUTES[index]

ATTRIBUTES (12 known profile fields):
├── name, dob, relationship, pets, hobbies, expertise,
├── favorite bands, favorite books, favorite tv, favorite movies,
└── location, notes (free-form)
```

## Model Fallback

**Entry:** `src/provider/modelFallbackMiddleware.js` → `createModelFallbackMiddleware()`

```
model call fails
├── classify the error:
│   ├── transient (HTTP 408/429/500/502/503/504, network error) → continue
│   └── 4xx client error or AbortError → re-throw, no fallback
├── walk the fallbackModels chain (ordered "provider:model" entries)
│   ├── subAgentsFallbackModels[agentName] overrides the chain for subagents
│   └── first entry that succeeds wins
└── chain exhausted → re-throw the original error

agent.resilience.modelRetry (separate, per-call retry):
├── re-dispatch the SAME model on transient errors with exponential backoff
│   (backoffFactor 2, initialDelayMs 1000, maxRetries)
└── never retries 4xx or user aborts
```

## Integration Servers

**Entry:** `index.js` → `--mode agui` / `--mode serve` / `--mode acp` CLI modes

```
index.js (integration server modes)
├── Consolidated web server (--mode agui or --mode serve; config.webRelay.enabled):
│   └── createSshWebServer({ config, aguiHandler, agentProtocolHandler })
│       → ONE server on config.webRelay.port (default 3000)
│       ├── SSH terminal relay (/ws) + sandbox IDE — always mounted
│       ├── AG-UI routes (config.webRelay.agui.enabled):
│       │   └── createAguiHandler → POST /agui, POST /agui/stream,
│       │       GET /agui/health; origin allowlist, connection cap (maxConnections)
│       └── Agent Protocol routes (config.webRelay.agentProtocol.enabled):
│           └── createAgentProtocolHandler → /runs, /threads, /store,
│               /assistants, /ok; auth.js: API keys
│               (MADZ_AGENT_PROTOCOL_API_KEYS, "userId:secret[:role]";
│               timing-safe compare) or JWT HS256 (MADZ_AGENT_PROTOCOL_JWT_SECRET);
│               roles viewer | member | admin
└── ACP (config.acp.enabled):
    └── stdio Agent Client Protocol server (src/acp/)
        ├── gates: exposeSkills, loadMemory, exposeSlashCommands
        └── editor.autoApprove → tool-call confirmation behavior
```

## Run Continuation

**Entry:** `src/run/` — `manager.js`, `buffer.js`, `observer.js`, `reconnect.js`

```
run lifecycle:
├── manager.js → tracks active runs (start, lookup, completion)
├── buffer.js → buffers run events so a late subscriber can catch up
├── observer.js → fans events out to connected clients
└── reconnect.js → single-use reconnect tokens:
    ├── token hashed at rest, 30-second TTL, max 5 attempts
    └── a dropped client resumes the stream without replaying from the start
```

## Shutdown Flow

**Entry:** `src/session/shutdown.js` → `handleShutdown()` + `registerShutdownHandler()`

```
registerShutdownHandler(cleanupFn)
├── process.on("SIGTERM", () => cleanup())
├── process.on("SIGINT", () => cleanup())
└── return () => process.off(...)

# index.js runShutdown (registered above, also called in CLI mode):
runShutdown()
├── gcManager.stop() (if initialized)
└── shutdownFn() → shutdownTelemetry()

# CLI chat mode exit:
runShutdown() → flushLogger() → process.exit(0)

# TUI exit (ink onExit):
handleShutdown({ onShutdown: () => { gcManager.stop(); shutdownFn() } })
└── flushLogger() → stdout.write("\n") → process.exit(0)
```

## File Dependencies

```
index.js
├── config/loader.js → config.js (ConfigSchema, DEFAULT_CONFIG), patch.js, schemas/*
│     └── js-yaml, zod
├── config/patch.js → zod
├── provider/openai.js → @langchain/openai
├── provider/tokenBudgetMiddleware.js → provider/tokenBudget.js, tiktoken encoding
├── agent/deepAgents.js → deepagents, @langchain/quickjs, @langchain/langgraph-checkpoint,
│     config/loader.js, memory/prompts.js, skills/registry.js, provider/openai.js,
│     provider/tokenBudgetMiddleware.js, tools/index.js, tools/email/index.js,
│     agent/coreBackend.js, agent/contextBackend.js, agent/agentDefinitions.js,
│     shared/logger.js, stream/transformers/index.js
├── agent/coreBackend.js → deepagents (LocalShellBackend)
├── agent/contextBackend.js → deepagents (FilesystemBackend), config/loader.js
├── tools/index.js → (all tool modules below)
│     ├── tools/clarify/ → node:fs/promises — clarification questions → clarifications.md
│     ├── tools/cron/ → scheduler/cron.js, node:child_process — cron job CRUD + run
│     ├── tools/skills/ → skills/registry.js — skill tool (load/create)
│     ├── tools/memory/ → memory/tools.js — key-value entry storage in memory/context/entries/
│     ├── tools/session/ → memory/reader.js — session tool (search/reflection)
│     ├── tools/code/ → vector/store.js, vector/embedder.js, vector/indexer.js —
│     │     code (hybrid vector+keyword search, worker-thread reindex)
│     ├── tools/date/ → date tool
│     ├── tools/process/ → node:child_process — background process management
│     ├── tools/sampling/ → ephemeral memory capture
│     ├── tools/agents/ → workspace/loadAgents.js — AGENTS.md discovery
│     ├── tools/web/ → sandbox/urlFilter.js, fetch — web tool (search/browse)
│     ├── tools/image/ → FAL_API_KEY — image tool (read/resize/metadata/convert/generate)
│     ├── tools/audio/ → OPENAI_API_KEY — audio tool (transcribe/speak)
│     ├── tools/docx/ → docx tool
│     ├── tools/xlsx/ → xlsx tool
│     ├── tools/pdf/ → pdf tool (read/generateHtml/generateMarkdown/merge/split/
│     │     watermark/signature/annotate)
│     ├── tools/pptx/ → pptx tool (read/create)
│     ├── tools/email/ → email provider factory (validateProviderConfig, createEmailProvider)
│     ├── tools/calendar/ → calendar provider
│     ├── tools/spreadsheet/ → spreadsheet computation
│     ├── tools/api/ → api tool (factory)
│     ├── tools/graphql/ → graphql tool
│     ├── tools/json/ → json tool
│     ├── tools/yaml/ → yaml tool
│     ├── tools/data/ → data tool
│     ├── tools/webhook/ → webhook tool
│     ├── tools/dns/ → dns tool (name.com API; NAMECOM_USERNAME/NAMECOM_TOKEN)
│     ├── tools/config/ → getConfig
│     └── tools/image → filesystem:read + network:outbound
├── sandbox/pathResolver.js → node:path  (live: tools/common.js)
├── sandbox/urlFilter.js → node:url  (live: tools/common.js, tools/web, tools/api, tools/graphql)
├── sandbox/fileTransfer.js → createFileTransfer (module implemented; production wiring pending)
├── sandbox/webhookDelivery.js → deliverWebhook (module implemented; production wiring pending)
├── provider/modelFallbackMiddleware.js → fallbackModels chain walk
├── agent/storeBackend.js → PersistentStore (memory/store/store.json)
├── agent/policyHooks.js → quota / contentFilter / auditLog hooks (fail-closed)
├── agent/hitlMiddleware.js → agent.interruptOn gating
├── agent/dynamicSystemPromptMiddleware.js → dynamicPrompt.fragments + featureFlags
├── agent/compiledGraphs.js → compiledGraphs config registration
├── agent/interpreterSubagents.js → QuickJS task() subagent dispatch
├── agent/langgraphFactory.js → makeGraph() (langgraph.json entry)
├── memory/consolidate.js → consolidateMemories() (memory-consolidation cron job)
├── run/ → manager.js, buffer.js, observer.js, reconnect.js — run continuation
├── web/ → aguiServer.js, aguiMapper.js, langGraphStream.js, relay.js, sshServer.js
├── acp/ → Agent Client Protocol server (stdio)
├── agentProtocol/ → server.js, threads.js, auth.js, permissions.js, protocol.js
├── skills/registry.js → discoverer.js, validator.js, agentMapper.js
├── skills/discoverer.js → js-yaml, node:fs/promises, node:path
├── skills/validator.js → types.js (zod schemas)
├── skills/types.js → zod
├── scheduler/scheduler.js → node:fs/promises — ScheduleManager CRUD class
├── scheduler/cron.js → node:child_process, node:fs/promises, node:path — Cron + writeEnvCron
├── scheduler/index.js → re-exports ScheduleManager, Cron, writeEnvCron
├── memory/writer.js → node:fs/promises, node:path, config/loader.js
├── memory/reader.js → js-yaml, node:fs/promises
├── memory/context.js → node:fs/promises, memory/reader.js, memory/profile.js
├── memory/retention.js → node:fs/promises
├── memory/expireEphemeralMemories.js → node:fs/promises, js-yaml
├── memory/gc.js → node:v8 — initGC/gc/isAvailable
├── memory/prompts.js → node:fs — loadSystemPrompt()
├── memory/profile.js → node:fs — ATTRIBUTES, loadProfile, saveProfile, hasProfile,
│     formatProfileContext, processOnboardingInput, sanitizeProfileData
├── session/factory.js → node:crypto (randomUUID)
├── session/stateManager.js
├── session/window.js → enforceContextWindow, trimConversation (exported; unused in prod paths)
├── session/checkpointer.js → @langchain/langgraph (MemorySaver),
│     @langchain/langgraph-checkpoint-sqlite (SqliteSaver)
├── session/loader.js → node:fs/promises, memory/reader.js
├── session/saver.js → node:fs/promises, memory/writer.js
├── session/onboarding.js → memory/profile.js — INIT → ATTRACTOR → COLLECT → SAVE → TRANSCEND
├── stream/transformers/index.js → createTurnTransformer()
├── vector/store.js → sqlite-vec — createVectorStore
├── vector/embedder.js → createEmbedder
├── vector/indexer.js → vector/chunker.js, indexerWorker.js — reindex()
└── telemetry/provider.js → @opentelemetry/sdk-node
```
