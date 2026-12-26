# Proposal

## Why

The madz sovereign software factory installs toolchains for Python, Ruby, Go, Java, Rust, Node.js, and Terraform, but C/C++ is absent from the review layer. `build-essential` provides gcc/g++/make so C/C++ can be compiled, but there are no linters, formatters, or static analyzers, and the review-code skill's rule catalog has no C/C++ rules. For a sovereign deployment this is a trust gap: C/C++ is where memory-safety vulnerabilities live, and a factory that cannot inspect C/C++ cannot claim coverage where it matters.

## What Changes

- Add `clang`, `clang-format`, `clang-tidy`, and `cppcheck` to the Dockerfile runtime stage apt-get install line.
- Add a build-time assertion (`RUN clang --version && clang-tidy --version && cppcheck --version`) after the existing Ruby assertion, so a broken C/C++ toolchain is caught at build time.
- Add `.skills/review-code/references/c-cpp.md`, a C/C++ rule catalog covering memory safety, undefined behavior, resource leaks, integer overflow, format string vulnerabilities, and common CWE classes.
- Add a C/C++ row to the Language Support table in `.skills/review-code/SKILL.md` (extensions `.c`, `.h`, `.cpp`, `.hpp`, `.cc`, `.cxx`, `.hxx`, catalog `references/c-cpp.md`).
- Update the review-code SKILL.md frontmatter description and compatibility lines to include C/C++.
- Add C/C++ fixture files with known defects under `tests/fixtures/` and a test verifying the rule catalog produces correct findings.

## Capabilities

### New Capabilities

- `container-c-cpp-toolchain`: The container image provides a functional C/C++ toolchain — clang, clang-format, clang-tidy, and cppcheck — verified at build time, so the software factory can build, format, lint, and statically analyze C/C++ codebases.
- `code-review-c-cpp-catalog`: The review-code skill provides a C/C++ rule catalog covering memory safety, undefined behavior, resource leaks, integer overflow, format string vulnerabilities, and common CWE classes, so C/C++ files in an audited tree are classified and scored deterministically.

### Modified Capabilities

- None.

## Impact

- `Dockerfile` — runtime stage apt-get install line and a new build-time assertion.
- `.skills/review-code/SKILL.md` — Language Support table, frontmatter description, compatibility line.
- `.skills/review-code/references/c-cpp.md` — new rule catalog.
- `tests/fixtures/` — new C/C++ fixture files.
- `tests/unit/` — new test verifying the C/C++ rule catalog.

## Non-goals

- Adding `clangd` (LSP server) for interactive analysis — deferred to a follow-up.
- Version pinning of the C/C++ tooling — Debian tracks stable releases.
- Any new npm packages.
