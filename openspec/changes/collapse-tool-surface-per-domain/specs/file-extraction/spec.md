# file-extraction

## MODIFIED Requirements

### Requirement: ZIP archive extraction

The system SHALL decompress ZIP-based document archives and extract their XML content files into a structured map of filename to content. The shared ZIP helper SHALL live in the tool-layer common module rather than in an operation-named directory, because its consumers span multiple product domains.

#### Scenario: Successful ZIP extraction
- **WHEN** a valid ZIP archive file path is provided
- **THEN** the system returns a map of filename strings to their XML content strings

#### Scenario: Corrupted ZIP archive
- **WHEN** a corrupted or invalid ZIP file is provided
- **THEN** the system throws a descriptive error without crashing

#### Scenario: Password-protected ZIP archive
- **WHEN** a password-protected ZIP file is provided
- **THEN** the system throws an error indicating the archive is password-protected

### Requirement: XML content retrieval by filename

The system SHALL locate specific XML files within a ZIP archive by their known filenames regardless of internal directory structure.

#### Scenario: Locate document.xml in docx
- **WHEN** the utility is asked for "word/document.xml" in a docx file
- **THEN** the system returns the XML content of that file

#### Scenario: Locate slide files in pptx
- **WHEN** the utility is asked for "ppt/slides/slide1.xml" in a pptx file
- **THEN** the system returns the XML content of that slide file

### Requirement: File format validation

The system SHALL validate that a file is a supported ZIP-based format before attempting extraction.

#### Scenario: Validate docx extension
- **WHEN** a file with `.docx` extension is provided
- **THEN** the system confirms it is a supported format

#### Scenario: Reject unsupported format
- **WHEN** a file with an unsupported extension is provided
- **THEN** the system throws an error listing supported formats

## REMOVED Requirements

### Requirement: Operation-named extraction directory

**Reason:** The extraction tools were grouped by operation rather than by product domain, which split single domains across two directories and was inconsistent with every other tool directory.

**Migration:** Each format's tool and parser move to its own product-domain directory under `src/tools/`. The shared ZIP and format-validation helpers move to the tool-layer common module. The operation-named directory and its barrel file are deleted.