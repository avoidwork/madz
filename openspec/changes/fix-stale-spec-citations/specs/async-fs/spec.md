# async-fs — Spec Delta

## MODIFIED Requirements

### Requirement: No blocking fs in async call chains
The system SHALL ensure that no file in the async call chain uses blocking fs operations. If a function is called from an async context, all fs operations within it and its transitive callees must be async.

#### Scenario: discoverSkills uses async fs
- **WHEN** `discoverSkills()` in `src/skills/discoverer.js` scans skill directories
- **THEN** it uses `readdir`, `stat`, `readFile`, and `access` from `node:fs/promises` instead of sync equivalents

#### Scenario: loadSession uses async fs
- **WHEN** `loadSession()` in `src/session/loader.js` reads session files
- **THEN** it uses `readFile`, `readdir`, and `stat` from `node:fs/promises` instead of sync equivalents

#### Scenario: detectShebang uses async fs
- **WHEN** `detectShebang()` in `src/sandbox/runner.js` reads a script's first line
- **THEN** it uses `readFile` and `access` from `node:fs/promises` instead of `readFileSync` and `existsSync`

> **Note (fix-stale-spec-citations):** the `detectShebang` scenario above is
> retained only because the delta format requires it; `src/sandbox/runner.js`
> and `detectShebang()` no longer exist and the scenario is dead. It should be
> dropped from the main spec at the next opportunity (it cannot be dropped via
> this change's delta).