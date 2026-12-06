# tts-tool

## MODIFIED Requirements

### Requirement: textToSpeech returns native structured object on success

The `audio` tool's `speak` action SHALL return a native structured object `{ ok: true, path, model, voice }` on success, where `path` is a `MEDIA:`-prefixed path to the saved audio file. The former `textToSpeech` tool name SHALL NOT be registered; speech synthesis is the `speak` action of the `audio` domain tool.

#### Scenario: Successful synthesis returns structured object
- **WHEN** the `speak` action successfully synthesizes audio for valid text, model, and voice
- **THEN** it returns `{ ok: true, path: "MEDIA:<filePath>", model, voice }` as a native object

#### Scenario: Success path includes model and voice
- **WHEN** the `speak` action succeeds with a given model and voice
- **THEN** the returned object includes the `model` and `voice` fields matching the request

### Requirement: textToSpeech returns native structured object on failure

The `speak` action SHALL return a native structured object `{ ok: false, error }` on failure, with a descriptive error message.

#### Scenario: Missing text returns error object
- **WHEN** the `speak` action is called without text or with empty text
- **THEN** it returns `{ ok: false, error: "Text is required and must be a non-empty string" }`

#### Scenario: Text too long returns error object
- **WHEN** the text exceeds 4096 characters
- **THEN** it returns `{ ok: false, error: "Text must be 4096 characters or fewer" }`

#### Scenario: Missing API key returns error object
- **WHEN** no API key is available from options or config
- **THEN** it returns `{ ok: false, error: "OPENAI_API_KEY is required for text-to-speech" }`

#### Scenario: Invalid model returns error object
- **WHEN** the model is not in the supported list
- **THEN** it returns `{ ok: false, error: "Invalid model: ..." }`

#### Scenario: Invalid voice returns error object
- **WHEN** the voice is not in the supported list
- **THEN** it returns `{ ok: false, error: "Invalid voice: ..." }`

#### Scenario: API failure returns error object
- **WHEN** the OpenAI TTS API returns a non-OK response or a network error occurs
- **THEN** it returns `{ ok: false, error: <descriptive message> }`

### Requirement: textToSpeech returns structured error on filesystem write failure

The `speak` action SHALL return a native structured object `{ ok: false, error }` when saving the audio to disk fails (e.g., `mkdir` or `writeFile` throws), rather than propagating the error out of the async function.

#### Scenario: Filesystem write failure returns error object
- **WHEN** the `speak` action successfully synthesizes audio but the `mkdir` or `writeFile` call to save the file fails
- **THEN** it returns `{ ok: false, error: <descriptive message> }` and does not throw

### Requirement: textToSpeech validates speed as a finite number

The `speak` action SHALL validate that `speed` is a finite number before calling the TTS API, and SHALL return a structured `{ ok: false, error }` if it is not.

#### Scenario: Non-numeric speed returns error object
- **WHEN** the `speak` action is called directly with a non-numeric `speed` value
- **THEN** it returns `{ ok: false, error: <descriptive message> }` instead of serializing `null` in the request body

### Requirement: textToSpeech enforces maxWriteSize on audio buffer

The `speak` action SHALL check the synthesized audio buffer length against `config.sandbox.maxWriteSize` before writing, and SHALL return a structured `{ ok: false, error }` if the buffer exceeds the limit.

#### Scenario: Oversized audio buffer returns error object
- **WHEN** the synthesized audio buffer length exceeds `config.sandbox.maxWriteSize`
- **THEN** it returns `{ ok: false, error: <descriptive message> }` and does not write the file

### Requirement: textToSpeech exposes configurable timeout

The `speak` action SHALL allow the TTS API request timeout to be configured, defaulting to 15000ms when not specified.

#### Scenario: Configurable timeout is honored
- **WHEN** a `timeout` value is provided to the `speak` action
- **THEN** the TTS API request uses that timeout instead of the hardcoded 15s default

### Requirement: textToSpeech validates output path against sandbox allowlist

The `speak` action SHALL validate the resolved output path against the sandbox allowlist before writing, and SHALL return a structured `{ ok: false, error }` if the path is outside the sandbox scope.

#### Scenario: Output path outside sandbox returns error object
- **WHEN** the resolved output path is not within the configured sandbox allowlist
- **THEN** it returns `{ ok: false, error: <descriptive message> }` and does not write the file

### Requirement: textToSpeech schema exposes openaiApiKey field

The `audio` tool schema SHALL expose an optional `openaiApiKey` field, consistent with the `image` tool's `generate` action.

#### Scenario: Schema accepts openaiApiKey
- **WHEN** the tool schema is inspected
- **THEN** it includes an optional `openaiApiKey` string field

## ADDED Requirements

### Requirement: Audio tool dispatches on an action enum

The `audio` domain tool SHALL expose speech synthesis and audio transcription as the `speak` and `transcribe` actions of a single tool, dispatching on an `action` enum. The former `textToSpeech` and `transcribeAudio` tool names SHALL NOT be registered.

#### Scenario: Speak action synthesizes audio
- **WHEN** the `audio` tool is invoked with `action: speak` and valid text
- **THEN** the system synthesizes audio and returns the structured result

#### Scenario: Transcribe action transcribes audio
- **WHEN** the `audio` tool is invoked with `action: transcribe` and a valid audio path
- **THEN** the system transcribes the audio and returns the structured result

#### Scenario: Unknown action is rejected
- **WHEN** the `audio` tool is invoked with an `action` value outside its enum
- **THEN** the system returns a structured error identifying the invalid action