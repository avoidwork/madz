# summarization-config — Spec Delta

## MODIFIED Requirements

### Requirement: Summarization config is validated by a Zod schema
The `summarization` config section SHALL be validated by a Zod schema (`SummarizationSchema`) in `src/config/schemas/summarization.js`, registered in `ConfigSchema` in `src/config/config.js`. The schema SHALL expose `keepMessages` (integer ≥ 0, default `10`) — the number of most recent messages kept verbatim after compaction — and `contextFraction` (number in (0, 1], default `0.8`) — the fraction of the model's context window at which auto-compaction fires. Unknown keys SHALL be rejected (`.strict()`).

#### Scenario: Valid token trigger config is accepted
- **WHEN** a config specifies `summarization: { keepMessages: 10, contextFraction: 0.5 }`
- **THEN** the schema validates successfully

#### Scenario: Valid message trigger config is accepted
- **WHEN** a config specifies `keepMessages: 20` with `contextFraction: 0.8`
- **THEN** the schema validates successfully

#### Scenario: Valid fraction trigger config is accepted
- **WHEN** a config specifies `contextFraction: 0.5`
- **THEN** the schema validates successfully

#### Scenario: Zero trigger value is rejected
- **WHEN** a config specifies `contextFraction: 0`
- **THEN** the schema rejects the config with a validation error

#### Scenario: Negative trigger value is rejected
- **WHEN** a config specifies `contextFraction: -0.5`
- **THEN** the schema rejects the config with a validation error

#### Scenario: Wrong trigger type is rejected
- **WHEN** a config specifies `contextFraction: "half"`
- **THEN** the schema rejects the config with a validation error

#### Scenario: Unknown keys are rejected
- **WHEN** a config specifies an unknown key inside `summarization`
- **THEN** the schema rejects the config with a validation error

#### Scenario: Absent section parses to documented defaults
- **WHEN** a config is parsed without a `summarization` section
- **THEN** the schema defaults to `{ keepMessages: 10, contextFraction: 0.8 }`

### Requirement: Summarization middleware factory passes trigger and keep explicitly
The orchestrator (`createDeepAgentsOrchestrator` in `src/agent/deepAgents.js`) SHALL construct the summarization middleware using the library `createSummarizationMiddleware` from `deepagents`, passing `model`, `backend`, an explicit `keep: { type: "messages", value: keepMessages }` (from `summarization.keepMessages`), and — when the model context length resolves — a `trigger: { type: "tokens", value: Math.floor(contextLength * contextFraction) }` where `contextFraction` comes from `summarization.contextFraction` (default 0.8). When the context length cannot be resolved, no explicit trigger is passed and the middleware falls back to the library's model-profile defaults.

#### Scenario: Enabled config returns the middleware
- **WHEN** the orchestrator is created with a resolvable model and backend
- **THEN** the library `createSummarizationMiddleware` is constructed with the configured `keep` and (when resolvable) the derived token trigger

#### Scenario: Disabled config returns null
- **WHEN** the summarization section is absent or its defaults apply
- **THEN** the middleware is constructed with the documented defaults (`keepMessages: 10`, `contextFraction: 0.8`) and behaves as a no-op when compaction never triggers

#### Scenario: Trigger without keep is not allowed
- **WHEN** the middleware is constructed
- **THEN** `keep` is passed explicitly from `summarization.keepMessages`, never relying on the library default

#### Scenario: Context length resolves and sets the trigger
- **WHEN** the model context length resolves to a positive value
- **THEN** the middleware receives `{ type: "tokens", value: Math.floor(contextLength * contextFraction) }` as the trigger

#### Scenario: Context length cannot be resolved
- **WHEN** the model context length does not resolve
- **THEN** no explicit trigger is passed and the library's model-profile defaults apply

## REMOVED Requirements

### Requirement: Custom middleware is wired into the orchestrator stack
**Reason:** Superseded — there is no custom `SummarizationMiddleware` class or same-name merge displacement anymore; the library middleware is constructed inline in `createDeepAgentsOrchestrator`. The replacement behavior is specified under the modified "Summarization middleware factory passes trigger and keep explicitly" requirement.
**Migration:** See the modified "Summarization middleware factory passes trigger and keep explicitly" requirement.

### Requirement: Custom middleware is proven to fire at runtime
**Reason:** Verification requirement tied to the removed custom middleware; runtime firing is now a property of the library middleware and is covered by the compaction behavior specs.
**Migration:** None required; compaction firing is exercised by existing compaction tests.

### Requirement: Subagent middleware stack behavior is documented and verified
**Reason:** Investigation requirement from the original change, completed and tied to the removed custom middleware design.
**Migration:** None required.

### Requirement: Offload filename scheme is confirmed empirically
**Reason:** Investigation requirement from the original change, completed and tied to the removed custom middleware design.
**Migration:** None required.

### Requirement: Summarization trigger is derived from model context length
**Reason:** Superseded — the trigger derivation now uses the configurable `summarization.contextFraction` (default 0.8) instead of a hardcoded 80%, and is covered by the modified "Summarization middleware factory passes trigger and keep explicitly" requirement.
**Migration:** See the modified "Summarization middleware factory passes trigger and keep explicitly" requirement.