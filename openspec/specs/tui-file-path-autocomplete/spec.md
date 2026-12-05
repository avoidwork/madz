# tui-file-path-autocomplete Specification

## Purpose
TBD - created by archiving change tui-file-path-autocomplete. Update Purpose after archive.

## Requirements

### Requirement: Trigger file picker on @ token
The system SHALL open the file picker only when the input contains an `@` token that is the trigger token at a word boundary (start of input or preceded by a space), the cursor is at the end of the token, and the token is followed by word characters. The trigger is validated with a regex using `\w`.

#### Scenario: Picker opens on @ followed by a character
- **WHEN** the user types `@` followed by a printable character in the input bar, where the `@` is at a word boundary (start of input or preceded by a space) and the cursor is at the end of the token
- **THEN** the file picker opens below the input showing matching file paths

#### Scenario: Picker does not open on bare @
- **WHEN** the input contains only `@` with no following character
- **THEN** the file picker does not open

#### Scenario: Picker does not open on @ mid-string
- **WHEN** the input contains `@` in the middle of a string (e.g., a pasted git repo URL `git@github.com:owner/repo.git`)
- **THEN** the file picker does not open

#### Scenario: Picker does not open on @ not preceded by a space
- **WHEN** the input contains `@` that is not preceded by a space and is not at the start of the input (e.g., `git@github.com`)
- **THEN** the file picker does not open

#### Scenario: Picker does not open on @ followed by a space
- **WHEN** the user types `@` and then a space
- **THEN** the file picker does not open

#### Scenario: Picker does not open on @ not at the end of input
- **WHEN** the cursor is not at the end of the `@` token (e.g., the cursor is before the `@` or the token has trailing characters after the cursor)
- **THEN** the file picker does not open

### Requirement: Cursor-aware filter derivation
The system SHALL derive the filter from the token at the cursor, where the token starts with `@` and is bounded by whitespace. The filter is the text between the `@` and the cursor.

#### Scenario: Filter is text between @ and cursor
- **WHEN** the cursor is within an `@` token
- **THEN** the filter is the text between the `@` and the cursor position

#### Scenario: Picker closes when cursor leaves the @ token
- **WHEN** the cursor moves out of the `@` token (before the `@` or into a different token)
- **THEN** the file picker closes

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

### Requirement: Results sorted alphabetically by locale
The system SHALL sort the file list alphabetically by locale collation, so the list is human-friendly and reads in a predictable order.

#### Scenario: Results are sorted alphabetically by locale
- **WHEN** the picker lists files
- **THEN** the files are sorted alphabetically by locale collation, regardless of path length

### Requirement: Filter is substring match only
The system SHALL treat the filter as a case-insensitive substring match against file paths, never interpolating it into a glob pattern.

#### Scenario: Filter is not used as a glob pattern
- **WHEN** the filter contains glob metacharacters (e.g., `*`, `?`, `[`)
- **THEN** those characters are treated literally as part of the substring match

#### Scenario: Filter matches case-insensitively
- **WHEN** the filter is `src` and a file is `SRC/foo.js`
- **THEN** the file is included in the results

### Requirement: Rotating window list
The system SHALL render up to 3 visible options at a time with a rotating window, using the `▸` indicator, so up/down scrolls through all results while 3 are visible. When the filter matches no files, the system SHALL render nothing below the input line — no empty message and no list entries — so the typed input line is never obscured.

#### Scenario: Up to 3 options visible
- **WHEN** there are more than 3 matching files
- **THEN** only 3 options are visible at a time

#### Scenario: Navigation scrolls through all results
- **WHEN** the user presses down past the last visible option
- **THEN** the window rotates to show the next options

#### Scenario: No message rendered when filter has no matches
- **WHEN** the `@` filter matches no files (e.g., a typo like `@src/confg`)
- **THEN** the file picker renders nothing below the input line — no " No matching files." message and no list entries — so the typed input remains visible and unobscured

### Requirement: Picker owns input while open
The system SHALL have the picker own all input while it is open, handling printable characters (insert at cursor), backspace (delete before cursor), left/right (move cursor), up/down (navigate list), Enter (select), and Escape (close).

#### Scenario: Printable characters insert at cursor
- **WHEN** the picker is open and the user types a printable character
- **THEN** the character is inserted at the cursor position and the filter updates

#### Scenario: Backspace deletes before cursor
- **WHEN** the picker is open and the user presses backspace
- **THEN** the character before the cursor is deleted and the filter updates

#### Scenario: Left/right move the cursor
- **WHEN** the picker is open and the user presses left or right
- **THEN** the cursor moves and the filter re-derives

#### Scenario: Enter selects the highlighted path
- **WHEN** the picker is open and the user presses Enter
- **THEN** the selected path replaces the `@` token and the picker closes

#### Scenario: Escape closes the picker
- **WHEN** the picker is open and the user presses Escape
- **THEN** the picker closes without selecting

### Requirement: Selection replaces @ token
The system SHALL replace the `@` token (from token start to token end) with the full selected path on Enter. When the selected entry is a directory, the inserted path SHALL retain its trailing `/` separator so the agent receives an unambiguous directory path.

#### Scenario: Path replaces token
- **WHEN** the user selects a path
- **THEN** the `@` token is replaced with the path as-is

#### Scenario: Directory path retains trailing separator
- **WHEN** the user selects a directory entry
- **THEN** the `@` token is replaced with the directory path including its trailing `/`

### Requirement: InputPanel unfocused while picker open
The system SHALL set the `InputPanel` to `focus={false}` while the picker is open, and the App-level `useInput` SHALL bail when the picker is open.

#### Scenario: InputPanel is unfocused while picker open
- **WHEN** the picker is open
- **THEN** the `InputPanel` does not capture keystrokes

#### Scenario: App-level handler bails when picker open
- **WHEN** the picker is open and the user presses up/down or Escape
- **THEN** the App-level `useInput` does not handle those keys (history nav / interrupt)
