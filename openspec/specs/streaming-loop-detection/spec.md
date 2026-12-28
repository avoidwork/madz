# streaming-loop-detection Specification

## Purpose
TBD - created by archiving change streaming-loop-detection. Update Purpose after archive.

## Requirements

### Requirement: Sentence Boundary Detection
The system SHALL buffer incoming streaming text chunks and emit complete sentences when sentence boundary characters (`.`, `!`, `?`) are detected.

#### Scenario: Sentence emitted on period boundary
- **WHEN** a streaming chunk contains text ending with a period followed by whitespace or end-of-stream
- **THEN** the sentence detector emits the complete sentence including the period

#### Scenario: Sentence emitted on exclamation boundary
- **WHEN** a streaming chunk contains text ending with an exclamation mark followed by whitespace or end-of-stream
- **THEN** the sentence detector emits the complete sentence including the exclamation mark

#### Scenario: Sentence emitted on question boundary
- **WHEN** a streaming chunk contains text ending with a question mark followed by whitespace or end-of-stream
- **THEN** the sentence detector emits the complete sentence including the question mark

#### Scenario: Partial chunks are buffered
- **WHEN** a streaming chunk does not contain a complete sentence (no boundary character)
- **THEN** the sentence detector buffers the chunk and waits for the next chunk

#### Scenario: Multiple sentences in one chunk
- **WHEN** a streaming chunk contains multiple complete sentences
- **THEN** the sentence detector emits each sentence separately in order

### Requirement: Sliding Window Sentence Tracking
The system SHALL maintain a sliding window of recent sentences with timestamps, release sentences older than 30 seconds, and track sentence frequency within the window.

#### Scenario: Sentence added to window
- **WHEN** a complete sentence is emitted by the sentence detector
- **THEN** the sliding window tracker adds the sentence with a timestamp to the window

#### Scenario: Old sentences are released
- **WHEN** a sentence in the window is older than 30 seconds
- **THEN** the sliding window tracker removes the sentence from the window

#### Scenario: Sentence frequency is tracked
- **WHEN** a sentence is added to the window
- **THEN** the sliding window tracker increments the frequency count for that normalized sentence

#### Scenario: Sentence normalization is consistent
- **WHEN** two sentences differ only in whitespace or case
- **THEN** they are treated as the same sentence for frequency tracking

### Requirement: Loop Detection Threshold
The system SHALL detect a loop when any sentence appears more than 3 times within the sliding window.

#### Scenario: Loop detected at threshold
- **WHEN** a sentence appears 4 or more times within the 30-second sliding window
- **THEN** the system emits a `{ type: 'loop_detected' }` callback event

#### Scenario: No loop below threshold
- **WHEN** a sentence appears 3 or fewer times within the 30-second sliding window
- **THEN** the system does NOT emit a loop_detected event

#### Scenario: Different sentences do not trigger loop
- **WHEN** multiple different sentences each appear 2 times within the window
- **THEN** the system does NOT emit a loop_detected event (no single sentence exceeds threshold)

### Requirement: Silent Loop Nudge
The system SHALL inject a silent nudge into the streaming pipeline when a loop is detected, following the existing RECURSION_LIMIT_MESSAGE pattern. When loop context is available, the nudge SHALL describe what looped (see the Loop Context Capture and Propagation requirement); otherwise it SHALL fall back to the generic "You're looping" message.

#### Scenario: Nudge is emitted as special event
- **WHEN** a loop is detected
- **THEN** the system emits a `{ type: 'loop_detected' }` event into the streaming callback pipeline

#### Scenario: Tool-loop nudge names the tool
- **WHEN** a tool-call loop is flagged and the loop context carries the repeated tool name
- **THEN** the nudge sent to the model names that tool and asks for a different approach

#### Scenario: Text-loop nudge indicates repetition
- **WHEN** a text loop is flagged and the loop context carries the repeated content
- **THEN** the nudge indicates the model is repeating the same text, with any quote length-bounded

#### Scenario: Nudge falls back when context is missing
- **WHEN** a loop is flagged but no loop context is available
- **THEN** the nudge is the generic "You're looping" message

#### Scenario: Nudge is silent and non-disruptive
- **WHEN** a loop_detected event is received by the TUI
- **THEN** the nudge is displayed silently without interrupting the stream or confusing the user

#### Scenario: Nudge follows existing pattern
- **WHEN** the loop nudge is injected
- **THEN** it uses the same message handling pattern as the historical RECURSION_LIMIT_MESSAGE nudge (the original `react.js` implementation no longer exists; the pattern lives on in the stream consumption layer)

### Requirement: Per-Stream Sampler State
The system SHALL maintain sentence sampler state per-stream, resetting the sliding window and buffer when a stream ends or is aborted.

#### Scenario: Sampler resets on stream end
- **WHEN** a streaming response completes normally
- **THEN** the sentence detector clears its buffer and the sliding window tracker resets

#### Scenario: Sampler resets on stream abort
- **WHEN** a streaming response is aborted (e.g., user presses escape)
- **THEN** the sentence detector clears its buffer and the sliding window tracker resets

#### Scenario: Concurrent streams have independent samplers
- **WHEN** multiple streams are active simultaneously
- **THEN** each stream has its own independent sentence detector and sliding window tracker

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

### Requirement: Word Chain Loop Detection
The system SHALL flag a loop when a word chain of `loopDetection.minChain` (default 3) to `loopDetection.maxChain` (default 8) words recurs more than `loopDetection.threshold` times anywhere in the recent word window. Chains are compared as exact normalized token sequences, so they are found across sentence and paragraph boundaries, not just back-to-back at the tail. This catches a model that keeps rephrasing the same thought in different sentences across multiple paragraphs, where no whole sentence is identical.

#### Scenario: A recurring word chain is flagged as a loop
- **WHEN** the stream repeats a 3-8 word chain more than `threshold` times across different sentences and paragraphs
- **THEN** the loop detector flags the stream as looping

#### Scenario: Distinct prose is not flagged
- **WHEN** the stream contains genuinely distinct prose with no recurring word chain
- **THEN** the loop detector does not flag the stream as looping

#### Scenario: Chain length is configurable
- **WHEN** `loopDetection.minChain` and `loopDetection.maxChain` are configured
- **THEN** the loop detector uses those values to decide which chain lengths to compare

### Requirement: Repeated Run Loop Detection
The system SHALL flag a loop when a unit of 1 to `loopDetection.maxRun` (default 50) words is repeated back-to-back more than `loopDetection.threshold` times anywhere in the recent word window. This catches word stuttering ("Ottawa, Ottawa, Ottawa") and phrase/paragraph loops ("Turn off phone notifications... " repeated). Units are compared as exact normalized token sequences.

#### Scenario: A word stutter is flagged as a loop
- **WHEN** the stream repeats a single word back-to-back more than `threshold` times
- **THEN** the loop detector flags the stream as looping

#### Scenario: A phrase loop is flagged as a loop
- **WHEN** the stream repeats a phrase back-to-back more than `threshold` times
- **THEN** the loop detector flags the stream as looping

#### Scenario: Run length is configurable
- **WHEN** `loopDetection.maxRun` is configured
- **THEN** the loop detector uses that value to decide the longest unit to compare

### Requirement: Subagent Reasoning Loop Detection
The system SHALL apply loop detection to subagent reasoning streams in addition to the main agent loop, so that a subagent repeating the same reasoning without making progress is detected and its stream abandoned. Subagent reasoning SHALL be keyed per subagent so concurrent subagents do not share detector state, and subagent loop detection SHALL be toggleable via configuration.

#### Scenario: Repeating subagent reasoning is flagged
- **WHEN** a subagent emits the same reasoning across consecutive turns without making progress
- **THEN** the loop detector flags the subagent reasoning stream as looping and the stream is abandoned

#### Scenario: Varied subagent reasoning is not flagged
- **WHEN** a subagent emits varied reasoning that makes progress
- **THEN** the loop detector does not flag the subagent reasoning stream

#### Scenario: Concurrent subagents are tracked independently
- **WHEN** multiple subagents stream reasoning concurrently
- **THEN** each subagent's reasoning is keyed separately so their detector states do not mix

#### Scenario: Subagent loop detection is configurable
- **WHEN** subagent loop detection is disabled via configuration
- **THEN** subagent reasoning is not fed to the loop detector

#### Scenario: Subagent turn lifecycle releases detector state
- **WHEN** a subagent reasoning turn ends
- **THEN** the subagent's detector state is released so it does not leak into the next turn

#### Scenario: Subagent loop surfaces through the loop-detected signal
- **WHEN** a subagent reasoning loop is detected
- **THEN** the loop-detected signal is returned so the orchestrator can nudge, escalate, or abort the subagent

### Requirement: Subagent Message Loop Detection
The system SHALL apply loop detection to subagent message streams in addition to subagent reasoning, so that a subagent repeating the same message text without making progress is detected and its stream abandoned. Subagent message text SHALL be keyed per subagent so concurrent subagents do not share detector state, and subagent message loop detection SHALL be gated by the same `loopDetection.subagent` toggle that gates subagent reasoning.

#### Scenario: Repeating subagent message text is flagged
- **WHEN** a subagent emits the same message text across consecutive turns without making progress
- **THEN** the loop detector flags the subagent message stream as looping and the stream is abandoned

#### Scenario: Varied subagent message text is not flagged
- **WHEN** a subagent emits varied message text that makes progress
- **THEN** the loop detector does not flag the subagent message stream

#### Scenario: Concurrent subagent message streams are tracked independently
- **WHEN** multiple subagents stream message text concurrently
- **THEN** each subagent's message text is keyed separately so their detector states do not mix

#### Scenario: Subagent message loop detection is configurable
- **WHEN** subagent loop detection is disabled via configuration
- **THEN** subagent message text is not fed to the loop detector

#### Scenario: Subagent message turn lifecycle releases detector state
- **WHEN** a subagent message turn ends
- **THEN** the subagent's detector state is released so it does not leak into the next turn

#### Scenario: Subagent message loop surfaces through the loop-detected signal
- **WHEN** a subagent message loop is detected
- **THEN** the loop-detected signal is returned so the orchestrator can nudge, escalate, or abort the subagent

### Requirement: Legitimate Repetitive Output Is Not Flagged
The system SHALL NOT count words with no letters or digits (such as `});` or `| --- | --- |`) toward loop detection, so structural lines never form a chain.

#### Scenario: Structural lines are not a loop
- **WHEN** a stream contains more than `threshold` lines such as `});` or markdown table separator rows
- **THEN** the loop detector does not flag the stream

### Requirement: Loop Detection Tunables Reach the Detector
The system SHALL pass `loopDetection.minChain` and `loopDetection.maxChain` from configuration to the loop detector.

#### Scenario: Configured chain lengths are used
- **WHEN** `loopDetection.minChain` and `loopDetection.maxChain` are configured
- **THEN** the detector's worker task carries those values

### Requirement: Tool-Call Loop Detection

The system SHALL flag a loop when the same tool is called repeatedly against the same target (same tool name + same target/argument) with no state change between calls. This is a distinct detection path from the word-chain text detector, which only observes streamed text and cannot see tool-call metadata.

#### Scenario: Repeated identical tool calls are flagged

- **WHEN** the same tool name and the same target/argument are called more than the configured repeat threshold times with no state change between calls
- **THEN** the system flags a loop

#### Scenario: Calls with an intervening state change are not flagged

- **WHEN** the same tool name and target are called but a state change occurs between calls
- **THEN** the system does not flag a loop

#### Scenario: Calls to different targets are not flagged

- **WHEN** the same tool name is called against different targets
- **THEN** the system does not flag a loop

#### Scenario: A single call is not flagged

- **WHEN** a tool is called only once against a target
- **THEN** the system does not flag a loop

#### Scenario: Tool-call metadata is validated before evaluation

- **WHEN** tool-call metadata (tool name, target, argument) is fed to the loop detector
- **THEN** the system validates it as untrusted input before evaluation

#### Scenario: Tool-call gating is configurable

- **WHEN** the tool-call loop detection is disabled via configuration
- **THEN** the system does not evaluate tool-call metadata for loops

### Requirement: Loop Context Capture and Propagation
The system SHALL capture what triggered a loop flag at the moment the flag is raised — the repeated tool name and target for tool-call loops, or the matched repeated chain or run for text loops — and SHALL propagate that context through the detector verdict, the stream consumption result, and the agent turn result, so the caller can compose an informative nudge. Context SHALL be captured at flag time, because the stream is abandoned when a loop is flagged.

#### Scenario: Tool-call loop carries tool context
- **WHEN** a repeated identical tool call is flagged
- **THEN** the loop context identifies the repeated tool by name

#### Scenario: Text loop carries the repeated content
- **WHEN** a recurring word chain or repeated run is flagged
- **THEN** the loop context carries the matched repeated sequence

#### Scenario: Context survives stream abandonment
- **WHEN** a loop is flagged and the stream is abandoned
- **THEN** the loop context is still returned to the caller, because it was captured at flag time

#### Scenario: Late verdicts carry context
- **WHEN** a loop is flagged by a check that completed after the stream ended and the verdict is collected at turn end
- **THEN** the collected verdict carries the loop context

#### Scenario: Context is additive and backward compatible
- **WHEN** a caller consumes the detector verdict or the stream consumption result without using the loop context
- **THEN** the existing boolean loop-detected behavior is unchanged
