# Design

## Context

See proposal.md — Why. Two subsystems are touched, and each already has an established pattern this change follows rather than invents:

- **Dockerfile.** The runtime stage (`FROM node:26-slim`) installs system packages in one `apt-get install -y` layer at line 23, followed by `rm -rf /var/lib/apt/lists/*`. Distribution-provided language toolchains (`golang`, `rustc`, `openjdk-21-jdk`) are unpinned. The image carries a build-time assertion pattern for the Ruby toolchain at line 103 (`RUN ruby --version && bundle --version && rails --version`), preceded by a comment explaining that a broken toolchain is caught at build time rather than at first use.
- **review-code skill.** Language-agnostic and deterministic: files are classified by extension, each language has a fixed rule catalog under `references/`, severity is a property of the rule, and the score/grade come from fixed weights and bands. Eight catalogs exist; `references/rust.md` is the closest structural model (rule table → structural rules → best practices). The Language Support table at `SKILL.md` lines 28-37 is the classification registry, and the "Unknown language" error handling at line 189 skips anything not in it.

Constraints: the audit method must stay deterministic (no judgment-graded severities), and the change must not alter the builder stage or any JavaScript runtime source.

## Goals / Non-Goals

**Goals:**
- Give the factory C/C++ *analysis* capability, not just compilation — `build-essential` already provides gcc/g++/make.
- Make the installed tooling actually exercised: a rule catalog the audit runs, registered so C/C++ files are not skipped.
- Keep both changes inside existing patterns so a future language addition is a copy of the same shape.

**Non-Goals:**
- No `clangd`/LSP integration, no version pinning, no build-system (CMake/Makefile) handling, no builder-stage changes.
- No change to the scoring weights, grade bands, or the audit's phase protocol — C/C++ joins the existing scheme, it does not extend it.

## Decisions

### 1. Append to the existing apt layer rather than adding a new one

The four packages go on the line-23 `apt-get install -y` list. A separate `RUN apt-get install` layer would add an image layer and, because the cache is removed at the end of the existing layer, would re-fetch package indexes. Alternatives considered: a dedicated "C/C++ tooling" layer (rejected — extra layer, duplicate `apt-get update`), and a multi-stage copy of clang binaries (rejected — no benefit over the distribution packages).

### 2. Assert on `clang`, `clang-tidy`, and `cppcheck`, not `clang-format`

The assertion mirrors the Ruby one: `RUN clang --version && clang-tidy --version && cppcheck --version`. `clang-format` ships in the same Debian `clang-format` package and has no separate failure mode worth a build gate; the two analyzers are the tools the audit depends on. Alternatives considered: asserting all four (rejected — `clang-format --version` adds no signal beyond the package install succeeding), and asserting via `dpkg -l` (rejected — inconsistent with the existing Ruby assertion style).

### 3. One catalog for C and C++, not two

The unsafe-function and memory-safety rule sets are nearly identical across the two languages; the differences are a handful of C++-only constructs. Splitting into `c.md` and `cpp.md` would duplicate most rules and force the classification table to carry two rows for one toolchain. The catalog notes where a rule is C-only or C++-only. Alternatives considered: two catalogs (rejected — duplication), and one catalog with no language scoping (rejected — a C++-only rule firing on a `.c` file is a false positive).

### 4. Rules target the unsafe functions specifically, not the safe replacements

Detection patterns name `strcpy`, `sprintf`, `gets`, `strcat`, and friends rather than matching all string handling. `snprintf` and bounds-checked equivalents are legitimate and must not fire. This keeps false positives low without weakening the rule: the unsafe functions have no safe reason to appear in new code.

### 5. Severity follows the existing scheme and is fixed per rule

`SEC-` rules carry critical/high, `BUG-` rules high/medium, `PERF-` rules medium/low — the same distribution the other catalogs use. The catalog states explicitly that severity is never a judgment call, matching the skill's determinism invariant. Alternatives considered: CWE-mapped severities (rejected — the skill's scoring weights are fixed and a CWE-derived severity would be a judgment input).

### 6. Fixture test verifies the catalog, not the toolchain

The test runs the catalog's detection patterns against C/C++ fixture files with known defects and asserts the expected rule IDs fire. It does not invoke clang or cppcheck — those are verified by the Dockerfile assertion at build time. This keeps the test fast and hermetic, and it tests the thing that can silently rot (the rule catalog), which is the part the issue's testing strategy is aimed at.

## Risks / Trade-offs

- **Image size growth from the clang toolchain** → contained by the existing single-layer install and apt cache cleanup; the factory cannot audit C/C++ without it, so the cost is the point of the change.
- **False positives on legitimate C/C++** → detection patterns target unsafe functions specifically (Decision 4); structural rules ship all-must-hold criteria so absence of evidence is not a finding.
- **Catalog drift** — rules that stop matching real code go unnoticed → the fixture test (Decision 6) fails when a rule's pattern no longer fires on a known defect.
- **C/C++ files in the madz repo itself** → the repo is JavaScript; adding the catalog does not change what the repo's own audits find, since no C/C++ source exists here. The fixtures are the only C/C++ files introduced.
- **Header-only and template-heavy C++** → the catalog is per-file by extension, so headers are audited like any other file; no build-system context is required or claimed.

## Migration Plan

No migration. The change is additive: a new package list, a new assertion, a new catalog file, and a new table row. Rollback is a revert of the commit — no state, no data, no API surface is touched.