# Spec Delta

## MODIFIED Requirements

### Requirement: Graceful fallback on write errors
The logger SHALL not crash if the log directory is unwritable. Writability SHALL be probed with an actual write test at load time (not merely directory creation), so a directory that exists on a read-only or permission-restricted mount reaches the fallback chain.

When both primary log streams fail, the logger SHALL create a single `/dev/null` stream and reuse it for both info and error fallback, rather than creating separate streams.

#### Scenario: Log directory is unwritable
- **WHEN** the log directory is set to an unwritable path (e.g., `/root-locked/`)
- **THEN** the logger initializes without throwing, falls back to `os.tmpdir()`, and no log entries are written to the original path

#### Scenario: Fallback directory is also unwritable
- **WHEN** both the primary and fallback directories are unwritable
- **THEN** the logger initializes without throwing and silently discards all log entries using a single `/dev/null` stream

#### Scenario: Single devNull stream reuse
- **WHEN** both info and error primary streams fail and fallback to `/dev/null`
- **THEN** only one `/dev/null` stream is created and reused for both info and error output

#### Scenario: Primary log directory exists but is read-only
- **WHEN** the logger initializes and the primary log directory already exists on a read-only mount (writes fail with EROFS or EACCES)
- **THEN** the writability probe fails, the logger falls back to `os.tmpdir()/madz/logs`, and no EROFS error surfaces

#### Scenario: Write fails asynchronously after streams are open
- **WHEN** an open pino file stream encounters EROFS or EACCES at write time
- **THEN** the logger replaces the failing stream with a dev-null (or silent) sink and emits no unhandled 'error' event to the process