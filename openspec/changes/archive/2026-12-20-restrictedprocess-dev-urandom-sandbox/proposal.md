# Proposal

## Why

The `restrictedProcess` tool runs shell commands inside a bubblewrap sandbox. Commands that read from `/dev/urandom` (e.g. random token generation via `head -c 16 /dev/urandom | base64`) fail because `/dev/urandom` is not accessible inside the sandbox. The `--dev /dev` flag creates a minimal devtmpfs whose device-node set varies by bwrap version and host `/dev` contents, so `/dev/urandom` is not reliably carried over.

## What Changes

- Add an explicit `--ro-bind /dev/urandom /dev/urandom` to the bubblewrap argument list in `buildBwrapArgs()` in `src/tools/restrictedProcess/index.js`, immediately after the `--dev /dev` block.
- Preserve the existing `--dev /dev` flag so standard device nodes (`null`, `zero`, `full`, `tty`) remain available.
- Add a unit test in `tests/unit/tools/restrictedProcess.test.js` asserting the generated bwrap args include an explicit `/dev/urandom` bind.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `restricted-process-tool`: The bubblewrap namespace isolation requirement is strengthened so the sandboxed command can read `/dev/urandom` regardless of what the `--dev` flag produces.

## Impact

- `src/tools/restrictedProcess/index.js` — `buildBwrapArgs()` argument list.
- `tests/unit/tools/restrictedProcess.test.js` — new unit test.
- No changes to `config.yaml`; the `sandbox.paths` list is used by the path-validation layer, not by bwrap's mount namespace.

## Non-goals

- No change to the `config.yaml` `sandbox.paths` allowlist.
- No change to the seccomp filter, prlimit, or Landlock layers.
- No writable host `/dev` bind (which would weaken sandbox isolation).
