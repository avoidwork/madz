# Proposal

## Why

madz is a sovereign software factory: organizations run it on infrastructure they control, auditing codebases they own. The runtime image installs toolchains for Python, Ruby, Go, Java, Rust, Node.js, and Terraform, and the `review-code` skill ships a rule catalog for exactly those languages. C/C++ is absent from both. `build-essential` already provides gcc/g++/make, so the container can *compile* C/C++ but cannot *audit* it — and C/C++ is where memory-safety vulnerabilities live. For a sovereign deployment that is a trust gap: the factory cannot claim coverage where it matters most.

## What Changes

- Add `clang`, `clang-format`, `clang-tidy`, and `cppcheck` to the runtime stage's apt install line.
- Add a build-time assertion that fails the image build if the C/C++ toolchain is incomplete, mirroring the existing Ruby toolchain assertion.
- Add a C/C++ rule catalog (`.skills/review-code/references/c-cpp.md`) covering memory safety, undefined behavior, resource leaks, integer overflow, format-string vulnerabilities, and command injection, with fixed severities.
- Register C/C++ in the `review-code` skill's Language Support table and frontmatter so C/C++ files are no longer silently skipped as an unknown language.

## Capabilities

### New Capabilities
- `container-c-cpp-toolchain`: The container image provides a functional C/C++ analysis toolchain — compiler, formatter, and two static analyzers — verified at build time, so the software factory can inspect the C/C++ codebases it is asked to audit.

### Modified Capabilities
- `review-code`: The skill's language coverage extends to C/C++. Files with C/C++ extensions are classified and audited against a new per-language rule catalog instead of being skipped as an unknown language, and the frontmatter advertises the extended coverage.

## Impact

- **`Dockerfile`** — two edits: the apt package list (line 23) and a new build-time assertion after the Ruby one (line 103).
- **`.skills/review-code/references/c-cpp.md`** — new rule catalog file.
- **`.skills/review-code/SKILL.md`** — Language Support table row, frontmatter `description`, `compatibility`, and `version`.
- **`tests/`** — C/C++ fixture files with known defects and a test verifying the catalog's rules fire against them.
- **Image size** — growth from the clang toolchain; contained by the existing single-layer install and apt cache cleanup.
- **No JavaScript runtime source changes** — the existing test/lint/coverage suite is unaffected but must still pass.

## Non-goals

- `clangd` (LSP server) — deferred to a follow-up; it does not change the deterministic audit method.
- Version pinning of the clang toolchain — Debian tracks stable releases, matching how `golang`, `rustc`, and `openjdk-21-jdk` are handled.
- Build-system integration (CMake, Makefile) — the audit is per-file by extension, so no build-system handling is required.
- Changes to the builder stage or to any skill other than `review-code`.