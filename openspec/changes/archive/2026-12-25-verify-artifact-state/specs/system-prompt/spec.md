# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
