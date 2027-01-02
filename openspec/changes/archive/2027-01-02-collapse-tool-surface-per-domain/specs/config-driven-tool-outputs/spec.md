# config-driven-tool-outputs

## MODIFIED Requirements

### Requirement: File-producing tools resolve output directory from config.memory.toolsDir

The file-producing tools (`clarify`, the `pptx` tool's `create` action, the `pdf` tool's output-producing actions, `spreadsheet`, and the `audio` tool's `speak` action) SHALL resolve their output directory from `config.memory.toolsDir` via `loadConfig()`, defaulting to `memory/tools/` when the config value is absent. The former `generatePptx`, `generatePdf`, and `textToSpeech` tool names SHALL NOT be registered.

#### Scenario: generatePptx defaults outputPath to toolsDir
- **WHEN** the `pptx` tool's `create` action is invoked without an `outputPath`
- **THEN** the output file is written under `config.memory.toolsDir` (default `memory/tools/`)

#### Scenario: generatePdf defaults outputPath to toolsDir
- **WHEN** a `pdf` tool action that produces a file is invoked without an `outputPath`
- **THEN** the output file is written under `config.memory.toolsDir` (default `memory/tools/`)

#### Scenario: spreadsheet defaults outputPath to toolsDir
- **WHEN** the `spreadsheet` tool is invoked without an `outputPath`
- **THEN** the output file is written under `config.memory.toolsDir` (default `memory/tools/`)

#### Scenario: tts writes to toolsDir
- **WHEN** the `audio` tool's `speak` action generates audio
- **THEN** the audio file is written under `config.memory.toolsDir` (default `memory/tools/`), not `~/voice-memos`

#### Scenario: pptx create defaults outputPath to toolsDir
- **WHEN** the `pptx` tool is invoked with `action: create` and no `outputPath`
- **THEN** the output file is written under `config.memory.toolsDir` (default `memory/tools/`)

#### Scenario: pdf output actions default outputPath to toolsDir
- **WHEN** a `pdf` tool action that produces a file is invoked without an `outputPath`
- **THEN** the output file is written under `config.memory.toolsDir` (default `memory/tools/`)

#### Scenario: speak writes to toolsDir
- **WHEN** the `audio` tool's `speak` action generates audio
- **THEN** the audio file is written under `config.memory.toolsDir` (default `memory/tools/`), not `~/voice-memos`