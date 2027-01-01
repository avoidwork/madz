# sandbox-file-api Specification

## Purpose

Provides HTTP API endpoints that resolve the sandbox workspace from thread metadata and expose file listings, file content, and unified diffs with strict path validation.

## Requirements

### Requirement: File listing endpoint
The system SHALL expose a `GET /api/sandbox/files` endpoint that returns a recursive file tree of the sandbox workspace.

#### Scenario: Successful file listing
- **WHEN** a client requests `GET /api/sandbox/files`
- **THEN** the server returns a JSON array of file and directory entries with relative paths

#### Scenario: Excluded directories omitted
- **WHEN** the workspace contains `.git` or `node_modules` directories
- **THEN** those directories and their contents are excluded from the listing

### Requirement: File content endpoint
The system SHALL expose a `GET /api/sandbox/file?path=<relative>` endpoint that returns the text content of a file within the sandbox.

#### Scenario: Existing file content returned
- **WHEN** a client requests a valid relative path to an existing text file
- **THEN** the server returns the file content with a 200 status and appropriate content type

#### Scenario: Non-existent file returns 404
- **WHEN** a client requests a path that does not exist in the sandbox
- **THEN** the server returns a 404 status

#### Scenario: Path outside sandbox returns 403
- **WHEN** a client requests a path that resolves outside the sandbox allowed paths
- **THEN** the server returns a 403 status without revealing whether the path exists

### Requirement: Diff endpoint
The system SHALL expose a `GET /api/sandbox/diff?path=<relative>` endpoint that returns a unified diff for a file.

#### Scenario: Modified file diff returned
- **WHEN** a client requests a diff for a file that has been modified
- **THEN** the server returns a valid unified diff format with 200 status

#### Scenario: Unmodified file returns empty diff
- **WHEN** a client requests a diff for a file with no changes
- **THEN** the server returns an empty diff body with 200 status

### Requirement: Path validation
The system SHALL validate all user-supplied file paths against the sandbox allowed paths before performing any filesystem operation.

#### Scenario: Directory traversal blocked
- **WHEN** a client supplies a path containing `../` sequences that escape the sandbox
- **THEN** the server rejects the request with a 403 status

#### Scenario: Symlink escape blocked
- **WHEN** a client supplies a path that resolves via symlink to outside the sandbox
- **THEN** the server rejects the request with a 403 status

### Requirement: No credential exposure
The system SHALL NOT expose sandbox credentials, absolute filesystem paths, or internal configuration to the frontend.

#### Scenario: API response contains only relative paths
- **WHEN** the file listing or file content endpoint responds
- **THEN** all paths in the response are relative to the sandbox root, never absolute
