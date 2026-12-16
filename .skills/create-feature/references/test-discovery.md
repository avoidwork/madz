# Discover Related Tests

Before implementing, read existing tests to understand the project's testing conventions, patterns, and structure. This ensures new tests (if any are required by the tasks) follow the established style.

**Identify source files from the spec:** Look at the tasks in `tasks.md`, the design document, and spec deltas to determine which source files will be created or modified.

**Find related tests using these rules.** The `src/` and `tests/unit/` paths below are examples for a Node.js project; derive the actual source and test directories from the detected ecosystem (`PKG_MANAGER` from Step 3.6) and the project's layout, not from a hardcoded convention.

1. **Nested test directory** (most common): If the source file lives in `src/foo/bar.js`, look for `tests/unit/foo/bar.test.js` or `tests/unit/bar.test.test.js`. Mirror the directory structure.
2. **Flat test directory**: If tests live in a flat `tests/` or `tests/unit/` directory with no nesting, find tests by filename matching — e.g., `src/foo/bar.js` → `tests/bar.test.js` or `tests/bar.test.test.js`.
3. **Sibling test file**: Some projects place test files alongside source — e.g., `src/foo/bar.js` with `src/foo/bar.test.js` or `src/foo/bar.spec.js`.
4. **Module-level test**: If no exact match exists, look for a test file that covers the parent module or directory — e.g., `tests/unit/foo.test.js` covering everything in `src/foo/`.

**For each source file being created or modified:**

```bash
# Example: find related tests for src/scheduler/runner.js
# 1. Check nested test directory
ls tests/unit/scheduler/runner.test.js 2>/dev/null && echo "found: tests/unit/scheduler/runner.test.js"

# 2. Check flat test directory by name
ls tests/runner.test.js 2>/dev/null && echo "found: tests/runner.test.js"

# 3. Check sibling test file
ls src/scheduler/runner.test.js 2>/dev/null && echo "found: src/scheduler/runner.test.js"

# 4. Check parent module test
ls tests/unit/scheduler.test.js 2>/dev/null && echo "found: tests/unit/scheduler.test.js"
```

Read every test file you discover. Pay attention to:
- **Assertion style** — `assert`, `chai`, `node --test`, custom helpers
- **Mocking patterns** — how dependencies, external services, and config are mocked
- **Test structure** — `describe`/`it` nesting, fixture setup, teardown
- **Naming conventions** — test file and test case naming
- **Common helpers** — shared test utilities, factories, or fixtures

Write a brief summary of the patterns you found to `/tmp/${SESSION_ID}-test-patterns.md`. This becomes context for Step 7 when implementing tests.

If no related tests exist, note "No existing tests found — follow project conventions from AGENTS.md §3.5" and proceed.
