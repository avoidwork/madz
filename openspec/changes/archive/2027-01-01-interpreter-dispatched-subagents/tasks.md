# Tasks

## 1. Task Dispatch Module

- [x] 1.1 Create `src/agent/taskDispatch.js` exporting `TaskDispatchError` (extends Error, code `ETASKDISPATCH`) and `createTaskDispatcher({ registry, maxDepth, callerName, callerPermissions })`. The returned `task(name, instruction)` async function: validates name exists in registry, rejects self-delegation, checks depth against maxDepth, checks caller permissions are a superset of target's, then invokes the target. Verify: `node --test tests/unit/agent/taskDispatch.test.js` passes.

## 2. Unit Tests

- [x] 2.1 Create `tests/unit/agent/taskDispatch.test.js` covering: valid dispatch resolves, unknown name rejects, self-delegation rejects, depth exceeded rejects, privilege escalation rejects, depth counter increments correctly. Verify: `node --test tests/unit/agent/taskDispatch.test.js` passes.

## 3. Lint and Verification

- [x] 3.1 Run `npm run lint` and `node --test tests/unit/agent/`. Confirm no errors.