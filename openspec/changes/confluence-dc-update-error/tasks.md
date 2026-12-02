# Tasks

## 1. Fix the dc update request body

- [ ] 1.1 In `src/tools/confluence/index.js`, `case "update"` `dc` branch, initialise the PUT body as `const body = { id: String(input.id), type: "page" };` and add title/body/version as before. Verify the `dc` update unit test asserts the body contains `id` (string) and `type: "page"`.

## 2. Surface the server error on failure

- [ ] 2.1 In `src/tools/confluence/index.js`, in the `!result.ok` branch, defensively `JSON.parse(result.body)` (guarded by try/catch and a type check), extract `message`, and return `error: "${result.error}: ${detail}"` when present. Verify the failure-path unit test asserts `error` of the form `HTTP 400: <message>`.
- [ ] 2.2 Include `body: result.body` in the failure result alongside `status`, `error`, and `action`. Verify the failure-path unit test asserts `body` is returned.

## 3. Add regression tests

- [ ] 3.1 In `tests/unit/tools/confluence.test.js`, add tests asserting the `dc` update PUT body contains `id` (string) and `type: "page"`. Verify `npm run test` passes.
- [ ] 3.2 Add failure-path tests covering a JSON body with a `message`, a non-JSON body, and an empty body. Verify `npm run test` passes.

## 4. Verify

- [ ] 4.1 Run `npm run test`, `npm run lint`, and `npm run coverage` and confirm no regressions.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
