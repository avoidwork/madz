# tui-memory-panel Specification

## Purpose

Provides the TUI memories panel that lists canonical user memories and renders the selected memory's content in a split layout, with the list on the left and a bordered content render area on the right.

## Requirements

### Requirement: MemoryPanel SHALL render a split layout on wide terminals

`src/tui/memoryPanel.js` SHALL render the memory list (`SelectInput`) on the left and the bordered detail viewer on the right within a single `flexDirection: "row"` Box when the terminal width is at least 80 columns, with the list column at `flexGrow: 1` (1/3 of the row) and the detail viewer column at `flexGrow: 2` (2/3 of the row).

#### Scenario: Wide terminal renders split layout

- **WHEN** the terminal width is at least 80 columns and the memories panel is active
- **THEN** the memory list renders on the left and the bordered detail viewer renders on the right

#### Scenario: Narrow terminal falls back to stacked layout

- **WHEN** the terminal width is less than 80 columns and the memories panel is active
- **THEN** the memory list and detail viewer render stacked vertically

#### Scenario: Split layout uses 1/3 and 2/3 column widths

- **WHEN** the terminal width is at least 80 columns and the memories panel is active
- **THEN** the memory list column is 1/3 of the row and the detail viewer column is 2/3 of the row

### Requirement: MemoryPanel SHALL preserve selection and navigation behavior

`src/tui/memoryPanel.js` SHALL preserve the existing `SelectInput` items, `isFocused`, `onHighlight`/`onSelect` behavior (both calling `loadDetail`), and the Escape-to-return `useInput` handler.

#### Scenario: Selecting a memory updates the content render

- **WHEN** the user selects or highlights a memory in the list
- **THEN** the bordered detail viewer renders that memory's content

#### Scenario: Escape returns to conversation

- **WHEN** the user presses Escape while the memories panel is active
- **THEN** the view returns to the conversation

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

### Requirement: App SHALL render the MEMORIES panel

The App render switch in `src/tui/app.js` SHALL include a `currentView === PANELS.MEMORIES` branch that renders the memory panel, passing `config`, `onViewChange`, and `activeView`.

#### Scenario: Memories panel is reachable

- **WHEN** the user navigates to the memories view
- **THEN** the memory panel renders
