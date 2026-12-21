# Tasks

## 1. Background spawn error handling

- [ ] 1.1 Add a `child.on("error", ...)` listener in `executeBackground` before `unref()` that returns `{ ok: false, error: err.message }` on spawn failure; verify the background spawn-failure test passes
- [ ] 1.2 Return `{ ok: false, error }` from `executeBackground` when `child.pid` is undefined; verify the background spawn-failure test asserts `ok: false`

## 2. Foreground exit and timeout reporting

- [ ] 2.1 Change the foreground exit handler to use `code ?? 0` and capture the `signal` argument, surfacing it on the result; verify the signal-death test reports a non-zero exit and the signal name
- [ ] 2.2 Set a `timedOut: true` flag on the result when the timeout fires; verify the timeout test asserts `timedOut: true`

## 3. Regression tests

- [ ] 3.1 Add a background spawn-failure test asserting `ok: false` with the error and no host crash; verify the test passes
- [ ] 3.2 Add a signal-death test asserting the signal and non-zero exit are reported; verify the test passes
- [ ] 3.3 Add a timeout test asserting `timedOut: true`; verify the test passes
- [ ] 3.4 Run the restrictedProcess unit tests and verify they pass

## Workflow follow-up

- Commit and push the implementation to the open PR.
- Verify the application starts.
- Audit results against the specs and goals.
- Archive the change.
- Update the PR title and description.
- Post audit results as a PR comment and comment on issue 2704.
