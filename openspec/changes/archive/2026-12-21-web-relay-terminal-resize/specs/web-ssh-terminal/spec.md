# Spec Delta

## ADDED Requirements

### Requirement: Terminal refits on window resize
The system SHALL refit the terminal to fill the browser window whenever the window is resized, in addition to the initial fit on load.

#### Scenario: Window resized
- **WHEN** the user resizes the browser window
- **THEN** the terminal refits to fill the new viewport dimensions

#### Scenario: Window maximized or restored
- **WHEN** the user maximizes or restores the browser window
- **THEN** the terminal refits to fill the resulting viewport dimensions

#### Scenario: Rapid window resizing
- **WHEN** the user resizes the window rapidly
- **THEN** the terminal refits without excessive intermediate refits
