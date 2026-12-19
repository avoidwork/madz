# Proposal

## Why

The `network` boolean on the `restrictedProcess` tool does not actually grant network connectivity. When `network=true`, the code omits `--unshare-net`, but the base `--unshare-all` flag already unshares the network namespace, so egress is still blocked. Commands like `gh` fail with a misleading authentication error instead of a network error.

## What Changes

- Modify `buildBwrapArgs()` in `src/tools/restrictedProcess/index.js` to emit `--share-net` when `network=true`.
- Remove the redundant conditional `--unshare-net` push, which is dead configuration given `--unshare-all`.
- Update `tests/unit/tools/restrictedProcess.test.js` to assert `--share-net` is present when `network=true` and absent when `network=false`.
- Update the `restricted-process-tool` spec's bubblewrap requirement and its network scenarios to reflect `--share-net` semantics.

## Capabilities

### New Capabilities
<!-- None -->

### Modified Capabilities
- `restricted-process-tool`: The bubblewrap namespace isolation requirement and its network scenarios change. The system SHALL emit `--share-net` when network egress is allowed (retaining the network namespace under `--unshare-all`), and SHALL NOT emit `--share-net` when network egress is denied. The redundant `--unshare-net` conditional is removed.

## Impact

- `src/tools/restrictedProcess/index.js` — `buildBwrapArgs()` (lines 90-100).
- `tests/unit/tools/restrictedProcess.test.js` — exact-string assertion and `--unshare-net` presence/absence tests.
- `openspec/specs/restricted-process-tool/spec.md` — bubblewrap requirement and network scenarios.

## Non-goals

- No change to the tool schema, execution paths, config, or other sandbox primitives.
- No change to the default-deny posture: `network=false` continues to deny egress.
