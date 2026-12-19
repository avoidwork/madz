# Tasks

## 1. Tool implementation

- [x] 1.1 Create `src/tools/restrictedProcess/index.js` exporting `restrictedProcessTool` and `restrictedProcessImpl`, with a zod schema (`command`, `timeout`, `background`, `network`, `rlimits`) and command-length validation, and verify the module imports cleanly
- [x] 1.2 Implement process-group kill: spawn with `detached: true`, and on timeout signal `process.kill(-pid, 'SIGTERM')` then escalate to `SIGKILL` after a grace window, and verify a unit test asserts the group-kill path
- [x] 1.3 Implement rlimits via a `prlimit` wrapper (`--cpu`, `--as`, `--nofile`, `--nproc`) with graceful degradation when `prlimit` is unavailable, and verify a unit test asserts the wrapper flags
- [x] 1.4 Implement Landlock filesystem control via dynamic import of `landlock-js` with graceful degradation on `EOPNOTSUPP`/load failure, and verify a unit test asserts the `landlock: "unavailable"` path
- [x] 1.5 Implement network default-deny/allowlist reporting (`network` option, default false), and verify a unit test asserts the reported network state
- [x] 1.6 Implement bubblewrap namespace isolation with graceful degradation when `bwrap` is unavailable, and verify a unit test asserts the `bwrap: "unavailable"` path
- [x] 1.7 Resolve the working directory via `getProjectCwd() || config.cwd || process.cwd()` and verify a unit test asserts the resolved cwd

## 2. Registration

- [x] 2.1 Register `restrictedProcess` in `src/tools/index.js` (import, `TOOL_PERMISSIONS`, `TOOL_CLASSIFICATIONS`, `TOOLS`, and the `buildToolConfig` switch) and verify `buildToolConfig()` registers it
- [x] 2.2 Update `tests/unit/tool_index.test.js` registration assertions for the new tool and verify the suite passes

## 3. Tests

- [x] 3.1 Add `tests/unit/tools/restrictedProcess.test.js` covering command execution, command-length rejection, cwd resolution, process-group kill, rlimit enforcement, and graceful degradation, and verify the suite passes
- [x] 3.2 Run `npm run lint` and `npm run test` and verify both pass

## Workflow follow-up

- Archive the OpenSpec change and sync the delta specs into `openspec/specs/` (handled by the create-feature pipeline after implementation).
