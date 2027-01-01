# sandbox-ide-view Specification

## Purpose

Provides an IDE-like sandbox view in the madz web interface that displays a three-panel layout (file tree, code/diff viewer, chat) for observing agent file operations in real-time.

## Requirements

### Requirement: Three-panel IDE layout
The system SHALL render a three-panel layout with a file tree on the left, a code/diff viewer in the center, and a chat panel on the right.

#### Scenario: Sandbox view renders three panels
- **WHEN** a user navigates to the sandbox IDE view
- **THEN** the interface displays three side-by-side panels: file tree (left), code viewer (center), and chat (right)

#### Scenario: Panels are resizable
- **WHEN** a user drags a panel divider
- **THEN** the adjacent panels resize proportionally to accommodate the new dimensions

### Requirement: File tree navigation
The system SHALL display a recursive file tree of the sandbox workspace and allow users to navigate and select files.

#### Scenario: File tree populates from API
- **WHEN** the sandbox view loads
- **THEN** the file tree fetches and displays the workspace file structure from the sandbox file API

#### Scenario: File selection loads content
- **WHEN** a user clicks a file in the tree
- **THEN** the center panel displays that file's content with line numbers

#### Scenario: Folder expand and collapse
- **WHEN** a user clicks a folder in the file tree
- **THEN** the folder expands to show its children or collapses to hide them

### Requirement: Code viewer with syntax highlighting
The system SHALL display file content with line numbers and basic syntax highlighting for recognized language patterns.

#### Scenario: File content displayed with line numbers
- **WHEN** a file is selected in the tree
- **THEN** the center panel shows the file content with sequential line numbers

#### Scenario: Syntax highlighting applied
- **WHEN** a source code file is displayed
- **THEN** keywords, strings, and comments are visually distinguished via color

### Requirement: Diff visualization
The system SHALL render unified diffs with color-coded lines distinguishing additions, removals, and context.

#### Scenario: Diff view shows color-coded changes
- **WHEN** a user toggles diff view for a file
- **THEN** added lines display with a green background, removed lines with a red background, and context lines render normally

#### Scenario: Diff line numbers shown
- **WHEN** a diff is rendered
- **THEN** line numbers are displayed for both the old and new file versions

### Requirement: View mode switching
The system SHALL allow users to switch between the terminal view and the sandbox IDE view.

#### Scenario: Toggle to sandbox view
- **WHEN** a user activates the sandbox view mode
- **THEN** the interface transitions from the terminal to the three-panel IDE layout

#### Scenario: Toggle to terminal view
- **WHEN** a user activates the terminal view mode
- **THEN** the interface transitions from the IDE layout back to the terminal

### Requirement: XSS prevention in file rendering
The system SHALL sanitize all file content before rendering to prevent cross-site scripting attacks.

#### Scenario: Malicious file content is safe
- **WHEN** a file contains HTML or script tags
- **THEN** the content is rendered as escaped text, not executed as HTML
