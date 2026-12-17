# Spec Delta

## MODIFIED Requirements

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
