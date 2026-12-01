# Tasks

## 1. Report completion

- [ ] 1.1 Add `src/mcp/authNotify.js` (register/unregister handler, notify)
- [ ] 1.2 Report poll result from `startBackgroundPoll` via `options.onAuthComplete`
- [ ] 1.3 Pass `onAuthComplete` through the `mcpImpl` options in `src/tools/index.js`

## 2. TUI

- [ ] 2.1 Add `handleMcpAuthComplete` and register/unregister it in `src/tui/app.js`

## 3. Tests

- [ ] 3.1 Remove `todo` from the completion-hook test and copy the test file into `tests/unit/tools/`
- [ ] 3.2 Add TUI tests for success and failure messages

## 4. Verify

- [ ] 4.1 Run `npm run test`, `npm run lint`, `npm run coverage`
