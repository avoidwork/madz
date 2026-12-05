# Spec Delta

## MODIFIED Requirements

### Requirement: File list from cwd
The system SHALL glob the current working directory for files and directories using a fixed pattern, excluding `node_modules`, `.git`, and `dist`, with `onlyFiles: false`. Directory entries SHALL be marked with a trailing `/` so they are distinguishable from files in the listing.

#### Scenario: Files are listed from cwd
- **WHEN** the picker opens
- **THEN** the picker lists matching files from the current working directory

#### Scenario: Directories are listed from cwd
- **WHEN** the picker opens and the cwd contains directories
- **THEN** the picker lists matching directories from the current working directory, each marked with a trailing `/`

#### Scenario: Excluded directories are not listed
- **WHEN** the cwd contains `node_modules`, `.git`, or `dist` directories
- **THEN** files in those directories are not listed and the excluded directories themselves are not listed

#### Scenario: Empty directories are listed
- **WHEN** the cwd contains an empty directory
- **THEN** the empty directory is listed with its trailing `/` marker

### Requirement: Selection replaces @ token
The system SHALL replace the `@` token (from token start to token end) with the full selected path on Enter. When the selected entry is a directory, the inserted path SHALL retain its trailing `/` separator so the agent receives an unambiguous directory path.

#### Scenario: Path replaces token
- **WHEN** the user selects a path
- **THEN** the `@` token is replaced with the path as-is

#### Scenario: Directory path retains trailing separator
- **WHEN** the user selects a directory entry
- **THEN** the `@` token is replaced with the directory path including its trailing `/`