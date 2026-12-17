# Spec Delta

## MODIFIED Requirements

### Requirement: MemoryPanel SHALL render the detail viewer as a bordered area

`src/tui/memoryPanel.js` SHALL render the selected memory's content (frontmatter + body via `MarkdownText`) in a bordered Box (`borderStyle: "single"`, `borderColor: "gray"`) that applies `paddingX: 1` and `paddingY: 1` so the rendered content is inset from the border.

#### Scenario: Memory content renders in a bordered area

- **WHEN** a memory is selected
- **THEN** its frontmatter and body render inside a bordered Box

#### Scenario: Detail viewer content is inset from the border

- **WHEN** the memory panel renders the selected memory's detail content in the bordered detail viewer Box
- **THEN** the detail viewer Box applies `paddingX: 1` and `paddingY: 1`, insetting the frontmatter and body content from the single-line border

#### Scenario: Frontmatter and body sub-boxes carry no additional padding

- **WHEN** the detail viewer renders the frontmatter sub-box and the body sub-box
- **THEN** neither sub-box applies its own `paddingX` or `paddingY`, and the frontmatter sub-box preserves its `marginBottom: 1` separation from the body
