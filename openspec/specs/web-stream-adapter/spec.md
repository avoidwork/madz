# web-stream-adapter Specification

## Purpose

Defines the pure, framework-free adapter that folds madz LangGraph stream events into the `{ messages, values, subagents }` shape consumed by `@langchain/react` `useStream`, so web frontends can render agent streams without custom stream parsing.

## Requirements

### Requirement: Stream events fold into useStream-compatible state

The adapter SHALL accept madz LangGraph stream events (the same event shapes processed by the stream consumer) and fold them into a state object containing `messages`, `values`, and `subagents`. The adapter SHALL be a pure module with no React or DOM dependency.

#### Scenario: Message chunks accumulate

- **WHEN** text message chunk events for the same message arrive in sequence
- **THEN** the adapter's `messages` array contains a single message whose content is the concatenation of the chunks in arrival order

#### Scenario: Tool-call events are preserved

- **WHEN** a tool-call start event and its completion event arrive
- **THEN** the corresponding message in `messages` carries the tool call with its name and arguments

#### Scenario: Terminal event finalizes state

- **WHEN** a terminal (completion) event arrives
- **THEN** the adapter marks the stream as complete and subsequent non-terminal events do not mutate the state

### Requirement: Malformed events are ignored defensively

The adapter SHALL ignore malformed, partial, or unrecognized events without throwing, leaving the current state unchanged.

#### Scenario: Malformed event does not corrupt state

- **WHEN** an event that is not an array, lacks a recognizable payload, or has an unknown event type is folded
- **THEN** the adapter returns the previous state unchanged and does not throw

### Requirement: Custom state projections derive from stream events

The adapter SHALL support custom state projections that derive a todo list and subagent status map from stream events using incremental merge semantics, exposed via the `values` channel.

#### Scenario: Todo events merge into the projection

- **WHEN** todo update events arrive across multiple folds
- **THEN** the `values` projection contains the merged todo list reflecting the latest state of each todo item

#### Scenario: Empty stream yields empty projections

- **WHEN** the adapter is created and no events have been folded
- **THEN** `messages` is an empty array and the projections in `values` are empty

#### Scenario: Events after terminal event are ignored

- **WHEN** events arrive after the terminal event has been folded
- **THEN** the projections and messages remain unchanged
