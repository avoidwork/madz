# hitl-allowed-decisions Specification

## Purpose

Lets a tool declare the exact set of decisions a human-in-the-loop interrupt permits,
and makes the resume path validate the incoming decision strictly against that declared
set, failing closed so an unrecognised decision never defaults to approve.

## Requirements

### Requirement: Tools SHALL declare allowedDecisions to constrain their interrupt

A tool that pauses the agent for human input MAY declare an `allowedDecisions` list
naming the decisions permitted for that interrupt (e.g. `approve`,
`approve-with-modification`, `deny`). When declared, the list MUST be honored by the
interrupt and the resume path. The declaration lives on the tool definition, not on the
client's request.

#### Scenario: Tool declares three decisions
- **WHEN** a tool declares `allowedDecisions: ["approve", "approve-with-modification", "deny"]` and pauses the agent
- **THEN** the interrupt payload carries the declared `allowedDecisions` list

#### Scenario: Tool declares nothing
- **WHEN** a tool pauses the agent without declaring `allowedDecisions`
- **THEN** the interrupt behaves exactly as before (generic approve/deny), and no `allowedDecisions` field is emitted

### Requirement: The interrupt event SHALL carry the declared decisions to the client

When an interrupt carries `allowedDecisions`, the surfaced event SHALL include them so
the resuming client can render exactly those options. Clients MUST NOT infer the valid
set from the tool name.

#### Scenario: Declared decisions are surfaced
- **WHEN** an interrupt chunk carries `allowedDecisions` and the stream consumer surfaces it
- **THEN** the emitted event includes the `allowedDecisions` list unchanged

#### Scenario: Undeclared interrupt is surfaced unchanged
- **WHEN** an interrupt chunk carries no `allowedDecisions`
- **THEN** the emitted event contains no `allowedDecisions` field and existing consumers are unaffected

### Requirement: An empty allowedDecisions list SHALL be refused at interrupt construction

An interrupt with no valid answers is a bug. Constructing or surfacing an interrupt whose
declared `allowedDecisions` list is empty SHALL be refused with a clear error rather than
paused.

#### Scenario: Empty list is refused
- **WHEN** an interrupt is constructed with `allowedDecisions: []`
- **THEN** the system raises a domain error naming the problem
- **THEN** the agent is not paused on a decision-less interrupt

### Requirement: The resume path SHALL validate the decision against the declared set

When an interrupt declared `allowedDecisions`, the resume path SHALL validate the
incoming decision against that declared set and refuse anything outside it with a clear
error. The allowed set MUST come from the tool definition recorded at interrupt time,
never from the client's request.

#### Scenario: Declared decision is accepted
- **WHEN** the interrupt declared `["approve", "deny"]` and the resume arrives with `"deny"`
- **THEN** the resume proceeds and the agent continues

#### Scenario: Undeclared decision is refused
- **WHEN** the interrupt declared `["approve", "deny"]` and the resume arrives with `"approve-with-modification"`
- **THEN** the resume is refused with a clear error listing the permitted decisions
- **THEN** the agent is not resumed

#### Scenario: Non-string decision is refused
- **WHEN** the interrupt declared a decision set and the resume arrives with a non-string decision (e.g. a number or object)
- **THEN** the resume is refused with a clear error

#### Scenario: Client cannot widen its own permissions
- **WHEN** a client sends a decision that the tool never offered
- **THEN** the resume is refused, because validation uses the set recorded from the tool definition

### Requirement: A resume after interrupt expiry SHALL be refused

A resume arriving after the interrupt it answers has expired or been consumed SHALL be
refused with a clear error rather than silently resuming the wrong pause point.

#### Scenario: Expired interrupt resume is refused
- **WHEN** a resume arrives for an interrupt that is no longer pending
- **THEN** the resume is refused with a clear error

### Requirement: Undeclared tools SHALL keep approve/deny behaviour

Tools that declare no `allowedDecisions` SHALL keep the current approve/deny behaviour
unchanged, so existing interrupts and resumes are fully backwards compatible.

#### Scenario: Legacy resume still works
- **WHEN** an interrupt with no declared decisions is resumed with any answer
- **THEN** the resume proceeds exactly as it did before this capability existed
