# pdf-extraction

## MODIFIED Requirements

### Requirement: PDF text extraction

The system SHALL extract text content from PDF files and output it as structured markdown. The extraction SHALL be reachable as the `read` action of the `pdf` domain tool, which also exposes `generateHtml`, `generateMarkdown`, `merge`, `split`, `watermark`, `signature`, and `annotate`. The tool SHALL be registered under the name `pdf`; the former `generatePdf` tool name SHALL NOT be registered.

#### Scenario: Extract text from simple PDF
- **WHEN** the `pdf` tool is invoked with `action: read` on a PDF file with plain text content
- **THEN** the system outputs the extracted text as markdown paragraphs

#### Scenario: Extract text from multi-page PDF
- **WHEN** the `pdf` tool is invoked with `action: read` on a multi-page PDF
- **THEN** the system outputs text from all pages in sequential order

#### Scenario: Handle PDF with no extractable text
- **WHEN** the `pdf` tool is invoked with `action: read` on a PDF containing only images
- **THEN** the system returns an error indicating no text could be extracted

#### Scenario: Handle empty PDF file
- **WHEN** the `pdf` tool is invoked with `action: read` on an empty or minimal PDF
- **THEN** the system returns an empty string

#### Scenario: Handle PDF with special characters
- **WHEN** the `pdf` tool is invoked with `action: read` on a PDF containing Unicode characters
- **THEN** the system preserves Unicode characters in the output

### Requirement: PDF extraction error handling

The system SHALL provide descriptive error messages for PDF extraction failures.

#### Scenario: Handle corrupted PDF
- **WHEN** the `pdf` tool is invoked with `action: read` on a corrupted PDF
- **THEN** the system returns a descriptive error without crashing

#### Scenario: Handle password-protected PDF
- **WHEN** the `pdf` tool is invoked with `action: read` on a password-protected PDF
- **THEN** the system returns an error indicating the file is password-protected

## ADDED Requirements

### Requirement: PDF read action performs no writes

The `pdf` tool's `read` action SHALL NOT write to the filesystem. The tool registers on the union of its actions' permissions, so the `read` action must not depend on write access being exercised.

#### Scenario: Read does not create a file
- **WHEN** the `pdf` tool is invoked with `action: read`
- **THEN** no output file is written and only the extracted content is returned