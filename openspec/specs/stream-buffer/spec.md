# stream-buffer Specification

## Purpose

Captures stream events in a fixed-size ring buffer during client disconnection, enabling event replay on reconnect with sequence-numbered positioning.

## Requirements

### Requirement: Event buffering with sequence numbers

The system SHALL assign a monotonically increasing sequence number to each stream event and store events in a per-run ring buffer.

#### Scenario: Push event to buffer
- **WHEN** a stream event is produced during a run
- **THEN** the event is stored in the run's buffer with the next sequence number

#### Scenario: Retrieve events from position
- **WHEN** a client requests events from a given sequence number
- **THEN** the system returns all buffered events with sequence numbers greater than the requested position

### Requirement: Ring buffer eviction

The system SHALL evict the oldest events when the buffer reaches its configured capacity.

#### Scenario: Buffer at capacity
- **WHEN** a new event is pushed and the buffer is at its maximum capacity
- **THEN** the oldest event is evicted to make room for the new event

#### Scenario: Configurable capacity
- **WHEN** the buffer is created with a custom capacity
- **THEN** the buffer uses that capacity instead of the default (1000 events)

### Requirement: Gap detection on replay

The system SHALL detect when a client's requested position falls before the oldest buffered event and signal the gap.

#### Scenario: Requested position is before buffer start
- **WHEN** a client requests replay from a sequence number older than the buffer's oldest event
- **THEN** the system emits a gap marker event indicating events were lost

#### Scenario: Requested position is within buffer
- **WHEN** a client requests replay from a sequence number within the buffer's range
- **THEN** the system replays all events from that position forward without a gap marker
