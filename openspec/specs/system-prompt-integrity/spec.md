# system-prompt-integrity Specification

## Purpose

Defines the invariants the authored system prompt must satisfy: internal consistency between its rules, accuracy about what the harness actually renders, and preservation of the load-time token strings that `loadSystemPrompt` replaces.

## Requirements

### Requirement: Rules do not contradict each other

Every rule in `SYSTEM_PROMPT.md` SHALL be internally consistent with every other rule. Where two rules could apply to the same situation, the prompt SHALL state which takes precedence.

#### Scenario: Delegating an agent-mapped chained skill
- **WHEN** a skill is both agent-mapped and a chained workflow
- **THEN** the delegation and chaining rules together yield exactly one answer, and that answer is to delegate

#### Scenario: Skills with no agent mapping
- **WHEN** a skill has no agent mapping and its steps depend on each other
- **THEN** the chaining rule governs, and the delegation rule does not apply

#### Scenario: Precedence is scoped
- **WHEN** the precedence clause between the delegation and chaining rules is read
- **THEN** it applies to that pair only and does not override the subagent-overhead or sequential-handling rules

### Requirement: Retry budgets are distinguished by error class

The prompt SHALL state which retry rule governs a schema or validation error and which governs an operational failure, without altering either rule's existing budget.

#### Scenario: Schema or validation error
- **WHEN** a tool call fails with a schema or validation error
- **THEN** the prompt directs one retry and then a stop

#### Scenario: Operational failure
- **WHEN** a tool call fails for an operational reason such as an unavailable resource, a timeout, or a permission denial
- **THEN** the prompt directs adapting or reporting after the operational retry budget is exhausted

#### Scenario: Budgets are unchanged
- **WHEN** the retry rules are read after this change
- **THEN** neither rule's numeric budget differs from what it was before

### Requirement: The cwd mandate labels its exceptions

The environment rule mandating work stay within the current working directory SHALL label any sub-rule that directs work outside it as an explicit exception, rather than presenting it as a co-equal rule.

#### Scenario: Worktree sub-rule
- **WHEN** the worktree sub-rule is read
- **THEN** it is labeled as an exception to the cwd mandate

#### Scenario: Worktree behavior is unchanged
- **WHEN** the worktree sub-rule is read after this change
- **THEN** the worktree path convention and the guidance on passing the run directory to tools are unchanged

### Requirement: The directory-deletion escape hatch requires a read skill

The rule forbidding directory deletion SHALL permit a skill-documented deletion only when the skill has been read in the current session. The agent SHALL NOT claim a deletion is documented on the strength of an unread skill.

#### Scenario: Unread skill cannot authorize deletion
- **WHEN** the agent has not read a skill in the current session
- **THEN** it may not invoke the skill escape hatch to delete a directory

#### Scenario: Explicit user request is unrestricted
- **WHEN** the user explicitly asks for a directory to be deleted
- **THEN** the rule is honored directly without a gating question

#### Scenario: Agent-initiated cleanup still gates
- **WHEN** the agent decides on its own that a directory should be deleted
- **THEN** it asks a gating question and waits for explicit confirmation

### Requirement: Load-time tokens are annotated and preserved

The prompt SHALL note, in a form that does not render, that its load-time tokens are replaced when the prompt is assembled, so a raw read of the file is not mistaken for the prompt the agent sees. Token strings SHALL remain byte-identical.

#### Scenario: Annotation is present
- **WHEN** the raw `SYSTEM_PROMPT.md` file is read
- **THEN** a comment above the rule 3.1 token explains that the token is replaced at load time

#### Scenario: Annotation does not render
- **WHEN** the annotated prompt is rendered
- **THEN** the annotation is not visible to the reader of the assembled prompt

#### Scenario: Token strings survive
- **WHEN** the prompt is assembled after this change
- **THEN** every load-time token that was replaced before the change is still replaced

### Requirement: The prompt does not assert unverifiable facts about itself

The prompt SHALL NOT state a specific date, month, or year as the model's knowledge cutoff. It SHALL state that the training data is stale and that looking information up is the ideal response.

#### Scenario: No cutoff date
- **WHEN** the knowledge-cutoff rule is read
- **THEN** it contains no date, month, or year

#### Scenario: Lookup is preferred
- **WHEN** the knowledge-cutoff rule is read
- **THEN** it directs the agent to look information up rather than guess

#### Scenario: Uncertainty is still flagged
- **WHEN** the agent recalls a fact that may not be true or on-point
- **THEN** the rule still directs it to say so and to suggest searching for newer information

### Requirement: Configurable values are named as configurable

Where a rule depends on a value that is configurable, the rule SHALL name the config key as authoritative rather than asserting the current value as a constant.

#### Scenario: Tool output destination
- **WHEN** the tool-output fallback rule is read
- **THEN** it names the config key for the tool output directory as the authoritative destination

#### Scenario: Rule holds under a different value
- **WHEN** the configured tool output directory differs from the schema default
- **THEN** the rule still reads correctly

### Requirement: Rules describe only behavior the harness implements

Every statement the prompt makes about what the harness renders or does SHALL be verifiable against the code that produces it. The prompt SHALL NOT describe a structure, heading, or grouping that the harness does not emit.

#### Scenario: Skills catalog description
- **WHEN** the delegation rule describes the skills catalog injected into the prompt
- **THEN** the description matches what the catalog formatter actually emits

#### Scenario: Routing condition is stated
- **WHEN** the delegation rule states how a skill is routed to a subagent
- **THEN** it names frontmatter agent metadata and the config pattern map as the two sources

#### Scenario: Observability of routing is stated honestly
- **WHEN** the injected catalog does not surface a skill's agent mapping
- **THEN** the rule says so and directs the agent to consult the skill's frontmatter or the config pattern map before deciding

### Requirement: The sampling announcement is exempt from tool-name suppression

The rule forbidding mention of tool names to the user SHALL exempt the memory-capture announcement, so the prompt does not give opposite orders about the same disclosure.

#### Scenario: Announcement is permitted
- **WHEN** the agent captures a memory
- **THEN** the prompt permits it to tell the user, without violating the tool-name rule

#### Scenario: Narration is still suppressed
- **WHEN** the agent uses an ordinary tool
- **THEN** the tool-name rule still suppresses narration of that tool

#### Scenario: Capture behavior is unchanged
- **WHEN** the sampling instruction is read after this change
- **THEN** memories are still captured and the user is still told they can ask to see or delete them
