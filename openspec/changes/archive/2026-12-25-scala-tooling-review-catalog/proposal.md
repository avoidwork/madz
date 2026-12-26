# Proposal

## Why

The madz sovereign software factory installs toolchains for Python, Ruby, Go, Java, Rust, Node.js, Terraform, C/C++, and Lua, but Scala is absent from the review layer. The JVM runtime (openjdk-21, maven, gradle) is already present, but there is no Scala compiler and no Scala-specific static analysis — the factory can run JVM code but cannot audit Scala codebases. For a sovereign deployment, every language gap is a trust gap.

## What Changes

- Add `scala` to the Dockerfile runtime stage apt-get install line.
- Add a build-time assertion (`RUN scala -version`) after the existing Ruby assertion, so a broken Scala toolchain is caught at build time.
- Add `.skills/review-code/references/scala.md`, a Scala rule catalog covering Option handling (avoiding None dereference), pattern match exhaustiveness, implicit conversions, mutable state in concurrent code, and resource management (using blocks).
- Add a Scala row to the Language Support table in `.skills/review-code/SKILL.md` (extensions `.scala`, `.sbt`, catalog `references/scala.md`).
- Update the review-code SKILL.md frontmatter description and compatibility lines to include Scala.
- Add Scala fixture files with known defects under `tests/fixtures/` and a test verifying the rule catalog produces correct findings.

## Capabilities

### New Capabilities

- `container-scala-toolchain`: The container image provides a functional Scala compiler, verified at build time, so the software factory can compile and statically analyze Scala codebases.
- `code-review-scala-catalog`: The review-code skill provides a Scala rule catalog covering Option handling, pattern match exhaustiveness, implicit conversions, mutable state in concurrent code, and resource management, so Scala files in an audited tree are classified and scored deterministically.

### Modified Capabilities

- None.

## Impact

- `Dockerfile` — runtime stage apt-get install line and a new build-time assertion.
- `.skills/review-code/SKILL.md` — Language Support table, frontmatter description, compatibility line.
- `.skills/review-code/references/scala.md` — new rule catalog.
- `tests/fixtures/` — new Scala fixture files.
- `tests/unit/` — new test verifying the Scala rule catalog.

## Non-goals

- Adding a Scala LSP server for interactive analysis — deferred.
- Version pinning of the Scala tooling.
- Any new npm packages.
