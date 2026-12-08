# docx-extraction

## MODIFIED Requirements

### Requirement: DOCX to markdown conversion

The system SHALL convert `.docx` files to structured markdown, preserving headings, paragraphs, lists, tables, and inline formatting (bold, italic, code). The conversion SHALL be provided by the `docx` domain tool, registered under the name `docx` and sourced from its own product-domain directory rather than a shared operation-named directory.

#### Scenario: Extract headings from docx
- **WHEN** the `docx` tool is invoked on a docx file with heading styles
- **THEN** the system outputs markdown headings (`#`, `##`, `###`) matching the document hierarchy

#### Scenario: Extract paragraphs from docx
- **WHEN** the `docx` tool is invoked on a docx file with body text
- **THEN** the system outputs markdown paragraphs with proper line breaks

#### Scenario: Extract lists from docx
- **WHEN** the `docx` tool is invoked on a docx file with ordered or unordered lists
- **THEN** the system outputs markdown list items (`-` for unordered, `1.` for ordered)

#### Scenario: Extract tables from docx
- **WHEN** the `docx` tool is invoked on a docx file with tables
- **THEN** the system outputs markdown tables with proper column alignment

#### Scenario: Handle empty docx file
- **WHEN** the `docx` tool is invoked on an empty docx file
- **THEN** the system returns an empty string

#### Scenario: Handle missing document.xml
- **WHEN** the `docx` tool is invoked on a docx file without word/document.xml
- **THEN** the system throws a descriptive error

#### Scenario: Tool is registered under its domain name
- **WHEN** the tool registry is built
- **THEN** the `docx` tool is registered and no operation-named extraction tool is registered