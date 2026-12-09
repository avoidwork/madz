# error-logging — Spec Delta

## MODIFIED Requirements

### Requirement: All catch blocks log errors
The system SHALL log all caught errors using the structured `logger` singleton from `src/shared/logger.js`. No bare `catch {}` blocks are permitted per AGENTS.md §1.1. This includes silent catch forms — `catch (_err) { return ...; }` and `.catch(() => {})` — which SHALL either log the error or carry an explicit comment documenting why the swallow is intentional.

#### Scenario: Expected failures use debug level
- **WHEN** a file not found error occurs during skill discovery
- **THEN** the catch block logs via `logger.debug()` with the error message

#### Scenario: Unexpected failures use error level
- **WHEN** a schedule execution fails unexpectedly
- **THEN** the catch block logs via `logger.error()` with the error message

#### Scenario: Silent catches are eliminated
- **WHEN** any file in the codebase has a `catch {}` block
- **THEN** it has been replaced with `catch (err) { logger.debug(...) }` or `catch (err) { logger.error(...) }`

#### Scenario: Silent catch forms are logged or documented
- **WHEN** a catch block uses `catch (_err) { return ...; }` or `.catch(() => {})`
- **THEN** it either logs the error via the structured logger or includes an explicit comment stating why swallowing the error is intentional