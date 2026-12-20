# Tasks

## 1. Update review-code discovery exclusions

- [x] 1.1 Add `! -path './.venv*'`, `! -path './.venv-filter*'`, and `! -path './.husky*'` to the Phase 0 step 3 `find . -maxdepth 2 -type d` enumeration in `review-code/references/phase-protocol.md`, and verify the three patterns appear in that invocation.
- [x] 1.2 Add the same three exclusion patterns to the step 6 state-file-save `find . -maxdepth 2 -type d` invocation in `review-code/references/phase-protocol.md`, and verify the three patterns appear in that invocation.
- [x] 1.3 Verify the file still parses as valid markdown and the existing exclusion patterns and pipeline structure are preserved (no other behavior changed).

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
