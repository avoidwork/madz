# Spec Delta

## ADDED Requirements

### Requirement: Application logging routes through the structured logger
All application logging in `src/` SHALL flow through the structured `logger` singleton rather than raw `process.stderr.write`/`process.stdout.write`. Intentional user-facing terminal output is not logging and SHALL remain as `process.stdout.write`.

#### Scenario: Vector warn routes through logger
- **WHEN** the vector pipeline calls the `warn` helper in `src/vector/fileFilters.js`
- **THEN** the message is written via `logger.warn` and no raw `process.stderr.write` is used

#### Scenario: Vector debug routes through logger
- **WHEN** the vector pipeline calls the `debug` helper in `src/vector/fileFilters.js` and `DEBUG` includes "vector"
- **THEN** the message is written via `logger.debug` and no raw `process.stderr.write` is used

#### Scenario: TUI uncaught exception logs via logger.error
- **WHEN** an uncaught exception occurs in the TUI
- **THEN** the error is written via `logger.error` rather than raw `process.stderr.write`

#### Scenario: Terminal restore output preserved
- **WHEN** the TUI restores the terminal
- **THEN** the terminal-restore escape codes are written to `process.stdout.write` unchanged

#### Scenario: Conversational output preserved
- **WHEN** the CLI streams assistant text in `index.js`
- **THEN** the output is written to `process.stdout.write` unchanged
