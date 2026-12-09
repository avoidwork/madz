# system-logger — Spec Delta

## MODIFIED Requirements

### Requirement: Logger module exports structured logging methods
The `src/shared/logger.js` module SHALL export `logger` with methods `info`, `warn`, `error`, `debug`, and `fatal`. Each method accepts a message string and an optional structured data object.

#### Scenario: Info method writes to logger
- **WHEN** `logger.info("startup")` is called
- **THEN** a structured JSON log entry is written to the info log file

#### Scenario: Error method writes to logger
- **WHEN** `logger.error("crash", { err: someError })` is called
- **THEN** a structured JSON log entry is written to both the info log file and the error log file

#### Scenario: Warn method writes to logger
- **WHEN** `logger.warn("deprecation notice")` is called
- **THEN** a structured JSON log entry is written to the info log file

### Requirement: No console.* in production code
All `src/` files SHALL replace `console.log`, `console.warn`, and `console.error` with calls to `logger.info`, `logger.warn`, and `logger.error` respectively.

#### Scenario: Console removed from shutdown
- **WHEN** reviewing `src/session/shutdown.js`
- **THEN** no `console.error` calls remain; `logger.error` is used instead

#### Scenario: Console removed from scheduler
- **WHEN** reviewing `src/scheduler/cron.js`
- **THEN** no `console.warn` calls remain; `logger.warn` is used instead

#### Scenario: Console removed from tools
- **WHEN** reviewing `src/tools/cron/index.js`
- **THEN** no `console.warn` calls remain; `logger.warn` is used instead

#### Scenario: Console removed from gc
- **WHEN** reviewing `src/memory/gc.js`
- **THEN** no `console.warn` calls remain; `logger.warn` is used instead