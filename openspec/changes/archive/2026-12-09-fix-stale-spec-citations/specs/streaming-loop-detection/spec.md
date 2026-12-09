# streaming-loop-detection — Spec Delta

## MODIFIED Requirements

### Requirement: Integration with Streaming Pipeline
The system SHALL integrate the loop detector into the stream consumption layer (`consumeStream()` in `src/stream/consume.js`), which receives chunks from the agent's streaming events and passes them to an injected `loopDetector` (created by `createSegmentLoopDetector()` in `src/stream/loopDetector.js`) without modifying chunk data.

#### Scenario: Sampler intercepts chunks without modification
- **WHEN** text chunks arrive via the agent's streaming events
- **THEN** the sentence sampler receives the chunks for analysis but does not modify them before passing them to the callback

#### Scenario: Sampler is positioned between chunk processing and callback
- **WHEN** `consumeStream()` drains the agent stream
- **THEN** the sentence sampler sits between the raw chunk processing and the callback invocation

#### Scenario: Stream cleanup resets sampler
- **WHEN** the streaming loop exits (normal completion, error, or abort)
- **THEN** `loopDetector.reset()` is called and the sampler state is cleaned up so no memory leaks occur