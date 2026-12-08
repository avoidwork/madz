# pptx-extraction

## MODIFIED Requirements

### Requirement: PPTX to markdown conversion

The system SHALL convert `.pptx` files to structured markdown, preserving slide titles, bullet points, speaker notes, and basic text content. The conversion SHALL be reachable as the `read` action of the `pptx` domain tool, which also exposes a `create` action. The tool SHALL be registered under the name `pptx`; the former `generatePptx` tool name SHALL NOT be registered.

#### Scenario: Extract slide titles from pptx
- **WHEN** the `pptx` tool is invoked with `action: read` on a pptx file with slide titles
- **THEN** the system outputs markdown headings (`#`) for each slide title

#### Scenario: Extract bullet points from pptx
- **WHEN** the `pptx` tool is invoked with `action: read` on a pptx file with bullet points
- **THEN** the system outputs markdown unordered list items (`-`) for each bullet

#### Scenario: Extract speaker notes from pptx
- **WHEN** the `pptx` tool is invoked with `action: read` on a pptx file with speaker notes
- **THEN** the system outputs markdown text prefixed with "Speaker Notes:"

#### Scenario: Handle slides without titles
- **WHEN** the `pptx` tool is invoked with `action: read` on a pptx slide with no title text
- **THEN** the system outputs a numbered slide separator (e.g., `---`)

#### Scenario: Handle empty pptx file
- **WHEN** the `pptx` tool is invoked with `action: read` on an empty pptx file
- **THEN** the system returns an empty string

#### Scenario: Handle missing slide files
- **WHEN** the `pptx` tool is invoked with `action: read` on a pptx file with missing slide XML
- **THEN** the system skips the missing slide and continues processing remaining slides

## ADDED Requirements

### Requirement: PPTX creation is the create action of the pptx tool

The system SHALL expose PPTX presentation creation as the `create` action of the `pptx` domain tool. The `create` action SHALL be unreachable in a session where `filesystem:write` is not enabled, returning a structured error that names the required permission.

#### Scenario: Create a presentation with write enabled
- **WHEN** the `pptx` tool is invoked with `action: create` in a session with `filesystem:write` enabled
- **THEN** the system writes the presentation and returns its file path

#### Scenario: Create is rejected without write permission
- **WHEN** the `pptx` tool is invoked with `action: create` in a session without `filesystem:write`
- **THEN** the system returns a structured error naming `filesystem:write` and writes no file

#### Scenario: Read works without write permission
- **WHEN** the `pptx` tool is invoked with `action: read` in a session with only `filesystem:read` enabled
- **THEN** the system extracts the presentation normally

### Requirement: PPTX tool rejects a template path

The `pptx` tool SHALL NOT accept a `templatePath` input. The presentation library in use provides no file-based template import, so a template path could never be honored.

#### Scenario: Caller supplies a template path
- **WHEN** the `pptx` tool is invoked with a `templatePath` field
- **THEN** the system returns a structured error identifying the field as invalid

#### Scenario: No template loading remains in the tool
- **WHEN** the `pptx` tool's schema and implementation are inspected
- **THEN** no template-loading code path or field is present