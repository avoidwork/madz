# tui-cancelled-tool-messages Specification

## Purpose
TBD - created by archiving change hide-cancelled-tool-messages. Update Purpose after archive.

## Requirements

### Requirement: Cancelled tool messages are not rendered as tool calls
The TUI SHALL NOT render the synthetic cancelled ToolMessage that deepagents injects for a tool call left without a result — identified as a message with status "error" whose content matches the form "Tool call <name> with id <id> did not complete" — as a tool call, in the live stream or in restored history, while it SHALL remain in the provider message history. One detection signal SHALL serve both rendering paths.

#### Scenario: Live stream
- **WHEN** a cancelled tool message event arrives
- **THEN** no tool segment is rendered and its tokens still count toward context

#### Scenario: Restored history
- **WHEN** history containing a cancelled tool message is restored
- **THEN** the message is flagged `cancelled` and the message list skips it

#### Scenario: Resume path
- **WHEN** a stored conversation containing a cancelled tool message is loaded into the conversation view
- **THEN** the flagged exchange is skipped and not added to the message list

#### Scenario: Other tool messages
- **WHEN** a normal tool message or a non-cancelled error tool message arrives
- **THEN** it renders as usual

#### Scenario: Same text without error status
- **WHEN** a tool message carries the cancelled text but its status is not "error"
- **THEN** it renders as usual

#### Scenario: Stream event without a status
- **WHEN** a streamed tool event carries the cancelled text and no status field at all
- **THEN** it is treated as cancelled and not rendered
