# markdown-rendering

## ADDED Requirements

### Requirement: List-shaped code blocks render as nested lists

The system SHALL normalize message content that consists entirely of list items indented 4 or more spaces (which a markdown parser would otherwise treat as a code block) so that it renders as a nested list. After normalization, sibling list items MUST render on consecutive lines with no blank lines between them, regardless of nesting depth. Genuine code blocks — content containing any line that is not a list item — MUST be preserved and rendered as code.

#### Scenario: Over-indented nested list renders without blank lines

- **WHEN** message content contains list items indented 4 or more spaces, including blank lines between sibling items
- **THEN** the content renders as a nested list with sibling items on consecutive lines and no blank lines between them

#### Scenario: Genuine code block is preserved

- **WHEN** message content is indented 4 or more spaces but contains at least one line that is not a list item
- **THEN** the content renders as a code block, unchanged

#### Scenario: Mixed list-like and non-list content is preserved

- **WHEN** message content is indented 4 or more spaces and contains both list-item lines and non-list-item lines
- **THEN** the content renders as a code block, unchanged