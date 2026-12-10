# Tasks

## 1. Normalization helper

- [ ] 1.1 Add a pure exported function `deIndentListCodeBlock(text)` to `src/tui/markdownText.js` that de-indents content whose minimum non-blank-line indentation is ≥ 4 spaces and whose every non-blank line matches a list-item pattern (`* `, `- `, or `N. `); otherwise returns the text unchanged. Verify: unit test asserts de-indentation for qualifying input and identity for non-qualifying input.

## 2. Wire into the parse path

- [ ] 2.1 Call `deIndentListCodeBlock` in `parseMarkdownWithLinks` after sanitization and before the LRU cache lookup, so the cache keys on normalized text. Verify: `parseMarkdown("    * a\n\n    * b")` renders with no blank lines between siblings.

## 3. Regression tests

- [ ] 3.1 Add tests to `tests/unit/markdownText.test.js`: over-indented nested list renders without blank lines; genuine code block preserved; mixed list-like/non-list content preserved. Verify: `node --test tests/unit/markdownText.test.js` passes.

## 4. Integration verification

- [ ] 4.1 Run `npm run test` and `npm run lint` to confirm no regressions across the suite. Verify: both commands exit clean.

## Workflow follow-up

- Archive the OpenSpec change and push via commit-push.
- Update the PR title/description via update-pr.