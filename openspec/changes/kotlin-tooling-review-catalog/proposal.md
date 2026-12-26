# Proposal

## Why

The madz sovereign software factory installs toolchains for Python, Ruby, Go, Java, Rust, Node.js, Terraform, C/C++, Scala, and Lua, but Kotlin is absent from the review layer. The JVM runtime (openjdk-21, maven, gradle) is already present, but there is no Kotlin compiler and no Kotlin-specific static analysis — the factory can run JVM code but cannot audit Kotlin codebases. For a sovereign deployment, every language gap is a trust gap.

## What Changes

- Add the Kotlin compiler to the Dockerfile runtime stage via a download block (Kotlin is not in Debian repos), following the Terraform/tflint pattern.
- Add a build-time assertion (`RUN kotlinc -version`) after the existing Ruby assertion, so a broken Kotlin toolchain is caught at build time.
- Add `.skills/review-code/references/kotlin.md`, a Kotlin rule catalog covering null safety violations (platform types, `!!` abuse), coroutine misuse (GlobalScope, missing structured concurrency), data class pitfalls (mutable properties, equals/hashCode), and Java interop hazards.
- Add a Kotlin row to the Language Support table in `.skills/review-code/SKILL.md` (extensions `.kt`, `.kts`, catalog `references/kotlin.md`).
- Update the review-code SKILL.md frontmatter description and compatibility lines to include Kotlin.
- Add Kotlin fixture files with known defects under `tests/fixtures/` and a test verifying the rule catalog produces correct findings.

## Capabilities

### New Capabilities

- `container-kotlin-toolchain`: The container image provides a functional Kotlin compiler, verified at build time, so the software factory can compile and statically analyze Kotlin codebases.
- `code-review-kotlin-catalog`: The review-code skill provides a Kotlin rule catalog covering null safety, coroutine misuse, data class pitfalls, and Java interop hazards, so Kotlin files in an audited tree are classified and scored deterministically.

### Modified Capabilities

- None.

## Impact

- `Dockerfile` — runtime stage download block and a new build-time assertion.
- `.skills/review-code/SKILL.md` — Language Support table, frontmatter description, compatibility line.
- `.skills/review-code/references/kotlin.md` — new rule catalog.
- `tests/fixtures/` — new Kotlin fixture files.
- `tests/unit/` — new test verifying the Kotlin rule catalog.

## Non-goals

- Adding a Kotlin LSP server for interactive analysis — deferred.
- Version pinning of the Kotlin tooling.
- Any new npm packages.
