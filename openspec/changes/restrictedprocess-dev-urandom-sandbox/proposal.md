# Proposal

## Why

`/dev/urandom` is not reliably accessible inside the `restrictedProcess` bubblewrap sandbox. The `--dev /dev` flag creates a minimal devtmpfs whose device-node set varies by bubblewrap version and host `/dev` contents, so commands that read random bytes (e.g. token generation) can fail with a permission error. This breaks the create-feature skill, which relies on random reads in the sandbox.

## What Changes

- Bind `/dev/urandom` read-only inside the bubblewrap sandbox by adding an explicit `--ro-bind /dev/urandom /dev/urandom` to the argument list in `buildBwrapArgs()`.
- Update the `restricted-process-tool` spec to reflect that `/dev/urandom` is bound read-only (not writable via `config.sandbox.paths`), aligning the spec with the actual implementation.
- Verify the fix inside an actual bubblewrap execution, not just by modifying `config.yaml`.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `restricted-process-tool`: The bubblewrap namespace isolation requirement is updated so `/dev/urandom` is bound read-only in the sandbox, and the scenario describing `/dev/urandom` as bound writable via `config.sandbox.paths` is corrected.

## Impact

- `src/tools/restrictedProcess/index.js` — `buildBwrapArgs()` gains an explicit `--ro-bind /dev/urandom /dev/urandom`.
- `openspec/specs/restricted-process-tool/spec.md` — requirement and scenarios updated.
- No config, API, or dependency changes.

## Non-goals

- Not changing the writable binding of `/dev/null` or other device nodes.
- Not changing the `--dev /dev` mount itself.
- Not addressing `/dev/random` (only `/dev/urandom` is required by the issue).
