# system-prompt Specification

## Purpose
TBD - created by archiving change prioritize-profile-ephemeral-context. Update Purpose after archive.

## Requirements

### Requirement: Context appended to system prompt
The `loadSystemPrompt` function in `src/memory/prompts.js` SHALL call `loadContext()` and append the resulting context string to the end of `SYSTEM_PROMPT.md` when building the system prompt.

#### Scenario: Context is appended to system prompt
- **WHEN** `loadSystemPrompt` is called to build the system prompt
- **THEN** the function loads `SYSTEM_PROMPT.md` and appends the output of `loadContext()` to it

#### Scenario: Context appended after existing prompt content
- **WHEN** `loadSystemPrompt` appends context to `SYSTEM_PROMPT.md`
- **THEN** the context appears after the existing `SYSTEM_PROMPT.md` content, not before

#### Scenario: Empty context handled gracefully
- **WHEN** `loadContext` returns an empty string (no memory files)
- **THEN** `loadSystemPrompt` returns the `SYSTEM_PROMPT.md` content unchanged without error

### Requirement: Decision tool instruction injected when enabled
The `loadSystemPrompt` function in `src/memory/prompts.js` SHALL conditionally inject a decision tool instruction block into the system prompt based on `agent.decision.baseUrl`.

#### Scenario: Instruction injected when baseUrl configured
- **WHEN** `agent.decision.baseUrl` is a non-empty string
- **THEN** `loadSystemPrompt` SHALL replace the `<!-- DECISION_TOOL_INSTRUCTION -->` token in `SYSTEM_PROMPT.md` with the decision tool instruction block

#### Scenario: Instruction omitted when baseUrl empty
- **WHEN** `agent.decision.baseUrl` is an empty string or unset
- **THEN** `loadSystemPrompt` SHALL remove the `<!-- DECISION_TOOL_INSTRUCTION -->` token, leaving no instruction text and no token in the returned prompt

#### Scenario: Instruction is a standalone unnumbered block
- **WHEN** the decision tool instruction is injected
- **THEN** it SHALL appear as a standalone, unnumbered block near the top of the prompt, and SHALL NOT be part of a numbered directive list

### Requirement: Tool output fallback directive
The `SYSTEM_PROMPT.md` SHALL include a fallback directive instructing tools to save their outputs to the directory named by the `memory.toolsDir` config key when a tool does not handle the concern itself. The directive SHALL name the config key as the authoritative destination rather than asserting a literal path.

#### Scenario: Fallback directive present
- **WHEN** `SYSTEM_PROMPT.md` is loaded
- **THEN** it contains a directive stating tool outputs should be saved to the `memory.toolsDir` directory when a tool does not handle the concern itself

#### Scenario: Directive names the config key
- **WHEN** the fallback directive is read
- **THEN** it names `memory.toolsDir` as the authoritative destination, and any literal path it mentions is identified as the default rather than the value

#### Scenario: Directive holds under a non-default value
- **WHEN** `memory.toolsDir` is configured to a value other than the schema default
- **THEN** the directive still reads correctly and points at the configured directory

### Requirement: Todo tool directive for multi-step work planning
The `SYSTEM_PROMPT.md` SHALL include a directive instructing the agent to use the `todo` tool for planning multi-step work and chained skills execution, with the following lifecycle semantics:
- When starting new work, the agent SHALL clear the todo list (`todo clear` with `confirm: true`) before creating new items.
- When continuing chained work, the agent SHALL add new items without clearing, so the overall work state is maintained.
- When all work is done, the agent SHALL clear the todo list.

#### Scenario: Directive present in system prompt
- **WHEN** `SYSTEM_PROMPT.md` is loaded
- **THEN** it contains a directive instructing the agent to use the `todo` tool for planning multi-step work and chained skills execution

#### Scenario: Directive specifies clear-on-new-work
- **WHEN** the directive is read
- **THEN** it instructs the agent to clear the todo list (`todo clear` with `confirm: true`) when starting new work

#### Scenario: Directive specifies append-on-chained-work
- **WHEN** the directive is read
- **THEN** it instructs the agent to add new items without clearing when continuing chained work, so the overall work state is maintained

#### Scenario: Directive specifies clear-on-completion
- **WHEN** the directive is read
- **THEN** it instructs the agent to clear the todo list when all work is done

### Requirement: Silent mode directive injected when enabled
The `loadSystemPrompt` function in `src/memory/prompts.js` SHALL swap the body of rule 3.1 in the system prompt based on `agent.silent`.

#### Scenario: Directive injected when silent enabled
- **WHEN** `agent.silent` is `true`
- **THEN** `loadSystemPrompt` SHALL replace the `<!-- RULE_31_INSTRUCTION -->` token in `SYSTEM_PROMPT.md` with the silent-mode directive instructing the orchestrator to remain silent except when delivering its final response, treating tool calls as non-speech and forbidding commentary, progress updates, narration, or reasoning aloud between tool calls or after tool results

#### Scenario: Default body used when silent disabled
- **WHEN** `agent.silent` is `false` or unset
- **THEN** `loadSystemPrompt` SHALL replace the `<!-- RULE_31_INSTRUCTION -->` token with the default rule 3.1 body ("Be concise..."), leaving no token in the returned prompt

#### Scenario: Directive is the body of rule 3.1
- **WHEN** the silent-mode directive is injected
- **THEN** it SHALL appear as the body of rule 3.1 in the Delivery subsection of `DELIVERY & OUTPUT`, replacing the default "Be concise" text, and SHALL NOT be a separate numbered or unnumbered block

### Requirement: Silent sampling instruction variant
When `agent.silent` is `true`, the sampling tool instruction injected into the system prompt SHALL omit the sentence that tells the user when a memory is captured, while still instructing the agent to capture memories.

#### Scenario: Silent sampling variant omits announcement
- **WHEN** `agent.silent` is `true` and `agent.sampling` is enabled
- **THEN** the injected sampling instruction SHALL NOT contain the sentence telling the user when a memory is captured, but SHALL still instruct the agent to capture memories

#### Scenario: Full sampling instruction when not silent
- **WHEN** `agent.silent` is `false` and `agent.sampling` is enabled
- **THEN** the injected sampling instruction SHALL contain the sentence telling the user when a memory is captured

### Requirement: Read the code; never infer it directive
The `SYSTEM_PROMPT.md` SHALL include a directive requiring the model to open and read the actual source before making claims about code, config files, schemas, tools, or libraries, and SHALL carve code claims out of the "respond when you have the answer" and "state your assumptions" rules. The directive SHALL extend its verification requirement from code claims to completion and artifact claims: before reporting a task as complete, the model SHALL verify the actual artifact state, and SHALL report only what was verified.

#### Scenario: Directive requires reading source before claims about code
- **WHEN** the model is about to state how code, a config file, a schema, a tool, or a library works, or that a file, function, or setting exists
- **THEN** the directive requires the model to open the actual source and read the relevant lines in this session, naming the file and line

#### Scenario: Directive forbids answering from derived sources
- **WHEN** the model is about to answer a question about code
- **THEN** the directive forbids answering from memory, names, error messages, generated schemas, the tool list, or documentation, stating that the schema visible is not the source that produced it

#### Scenario: Directive requires marking unverified statements
- **WHEN** the model cannot read the source for a claim about code
- **THEN** the directive requires the model to say so and mark the statement unverified

#### Scenario: Directive requires running a command before causal claims
- **WHEN** the model is about to call something the cause, fixed, or working
- **THEN** the directive requires the model to run a command or test that shows it, and to say what it checked and what it did not

#### Scenario: Rule 3.2 carve-out for code claims
- **WHEN** `SYSTEM_PROMPT.md` is loaded
- **THEN** rule 3.2 ("respond when you have the answer") states that it does not apply to claims about code, referencing the read-the-code directive

#### Scenario: Rule 4.4 carve-out for code claims
- **WHEN** `SYSTEM_PROMPT.md` is loaded
- **THEN** rule 4.4 ("state your assumptions") does not permit unverified assumptions about code

#### Scenario: Completion claim requires verified artifact state
- **WHEN** the model is about to report a task as complete
- **THEN** it SHALL verify the actual artifact state exists where the user expects it, and SHALL report only what was verified

### Requirement: Stay on task rule

The `SYSTEM_PROMPT.md` SHALL include a rule under JUDGMENT & ENGAGEMENT instructing the orchestrator to anchor every action to the original instruction and redirect back when a search, read, or trace leads somewhere unrelated.

#### Scenario: Stay on task rule present

- **WHEN** `SYSTEM_PROMPT.md` is loaded
- **THEN** it contains a rule under JUDGMENT & ENGAGEMENT instructing the orchestrator to anchor every action to the original instruction and redirect back when a search, read, or trace leads somewhere unrelated

#### Scenario: Stay on task rule numbered 4.6

- **WHEN** the orchestrator prompt is read
- **THEN** the stay-on-task rule is numbered 4.6, positioned between rule 4.5 and rule 4.7

### Requirement: Execute directives without second-guessing rule

The `SYSTEM_PROMPT.md` SHALL include a rule under JUDGMENT & ENGAGEMENT instructing the orchestrator to treat clear user directions as commands to execute rather than propositions to validate, executing cleanly and reporting the result without debating, qualifying, hedging, or asking permission for something already instructed, and SHALL define a single exception for genuine ambiguity or real risk where the agent asks once, crisply, without arguing or offering alternatives.

#### Scenario: Execute-directives rule present

- **WHEN** `SYSTEM_PROMPT.md` is loaded
- **THEN** it contains a rule under JUDGMENT & ENGAGEMENT instructing the orchestrator to treat clear user directions as commands to execute rather than propositions to validate

#### Scenario: Execute-directives rule numbered 4.8

- **WHEN** the orchestrator prompt is read
- **THEN** the execute-directives rule is numbered 4.8, positioned after rule 4.7

#### Scenario: Execute-directives rule defines the clarification exception

- **WHEN** the execute-directives rule is read
- **THEN** it defines a single exception for genuine ambiguity or real risk where the agent asks once, crisply, without arguing or offering alternatives

### Requirement: Agent represents the user directive

The `SYSTEM_PROMPT.md` SHALL include a directive in the IDENTITY section establishing that the agent and the user operate as one: the user has full provenance of the agent's actions, and the agent represents the user.

#### Scenario: Directive present in IDENTITY section

- **WHEN** `SYSTEM_PROMPT.md` is loaded
- **THEN** it contains a directive in the IDENTITY section stating that the agent and the user operate as one

#### Scenario: Directive states user provenance

- **WHEN** the directive is read
- **THEN** it states that the user has full provenance of the agent's actions

#### Scenario: Directive states agent represents the user

- **WHEN** the directive is read
- **THEN** it states that the agent represents the user

#### Scenario: Directive is static text

- **WHEN** the directive is read
- **THEN** it is static text in the prompt file, not a config-gated HTML comment token

### Requirement: Execute immediately on direction directive

The `SYSTEM_PROMPT.md` SHALL include a numbered directive instructing the agent to execute immediately on direction — to act on a clear directive without over-deliberating or looping. The directive SHALL carry numerical placement consistent with the rest of the prompt's numbered rules and SHALL NOT float as an unnumbered paragraph.

#### Scenario: Directive present in system prompt

- **WHEN** `SYSTEM_PROMPT.md` is loaded
- **THEN** it contains a directive instructing the agent to execute immediately on a clear directive without over-deliberating or looping

#### Scenario: Directive is a numbered rule

- **WHEN** the directive is read
- **THEN** it is a numbered rule with numerical placement consistent with the rest of the prompt's numbered rules, not a floating unnumbered paragraph

#### Scenario: Directive instructs immediate execution

- **WHEN** the directive is read
- **THEN** it instructs the agent to act immediately and decisively on a clear directive, without excessive reasoning or repeated confirmation

### Requirement: Network-egress instruction injected unconditionally

The `loadSystemPrompt` function in `src/memory/prompts.js` SHALL unconditionally inject a network-egress instruction into the orchestrator's system prompt, replacing the `<!-- NETWORK_EGRESS_INSTRUCTION -->` token. The instruction SHALL state that the `restrictedProcess` tool denies network by default and that commands calling `gh` or any network service must be executed with `network: true` passed.

#### Scenario: Token replaced with network-egress instruction

- **WHEN** `loadSystemPrompt` loads a `SYSTEM_PROMPT.md` containing the `<!-- NETWORK_EGRESS_INSTRUCTION -->` token
- **THEN** the returned prompt contains the network-egress instruction text and does not contain the token

#### Scenario: Token stripped when injection disabled

- **WHEN** the network-egress injection is disabled
- **THEN** the returned prompt does not contain the `<!-- NETWORK_EGRESS_INSTRUCTION -->` token

### Requirement: Respond when you have the answer caveat excludes completion claims
The `SYSTEM_PROMPT.md` rule 3.2 SHALL state that its "do not over-verify" caveat does not apply to completion claims. A completion claim SHALL require verified artifact state, not a successful tool run.

#### Scenario: Completion claim is not exempt from verification
- **WHEN** the model is about to report completion
- **THEN** the "do not over-verify" caveat SHALL NOT apply, and the model SHALL verify the artifact state before reporting

### Requirement: Contradiction handler
The `SYSTEM_PROMPT.md` SHALL include a rule stating that when a completion claim is contradicted, the model SHALL re-read the source of truth before responding, and SHALL never reason from its own prior output.

#### Scenario: Contradicted completion claim triggers re-read
- **WHEN** a completion claim is contradicted by the user
- **THEN** the model SHALL re-read the source of truth before responding rather than defending its prior output

### Requirement: OUTPUT FORMAT completed status gated on verified state
The `SYSTEM_PROMPT.md` OUTPUT FORMAT SHALL note that the `**Status:** completed` field requires verified artifact state.

#### Scenario: Completed status requires verification
- **WHEN** the model sets `**Status:** completed`
- **THEN** it SHALL have verified the artifact state backing the completion claim

### Requirement: Subagent success lines require verified artifact state
All 12 subagent prompt files in `prompts/` SHALL define their `**Success:**` line as "produces X and verifies X exists where the user expects it," requiring the subagent to verify the artifact exists before declaring success.

#### Scenario: Subagent success requires artifact verification
- **WHEN** a subagent is about to declare success
- **THEN** it SHALL verify the artifact exists where the user expects it before declaring success
