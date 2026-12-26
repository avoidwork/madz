# Design

## Context

See proposal.md - Why. The review-code skill uses a deterministic per-language rule catalog: each language has a `references/<language>.md` file with a table of rule IDs, fixed severities, and grep-able detection patterns, plus structural rules and best practices. The Dockerfile runtime stage installs toolchains via a single apt-get line and asserts toolchain completeness at build time (the Ruby toolchain is the model).

## Goals / Non-Goals

- **Goals:** Add the C/C++ tooling to the Dockerfile with a build-time assertion; add a C/C++ rule catalog following the existing catalog structure; register C/C++ in the review-code Language Support table and description; add fixture tests.
- **Non-Goals:** No `clangd`; no version pinning; no new npm packages; no changes to the scoring weights or grade mapping (shared across languages).

## Decisions

- **Catalog structure mirrors `references/rust.md`.** The C/C++ catalog uses the same table shape (ID, Category, Rule, Severity, Detection), a Structural Rules section, and a Best Practices section. This keeps the audit method uniform across languages and lets the existing detection/scoring code run unchanged.
- **Rule IDs follow the existing namespace.** The catalog uses `SEC-*`, `BUG-*`, and `PERF-*` IDs consistent with the other catalogs, so findings aggregate into the same severity buckets. Severities are fixed per rule (critical/high/medium/low) and never re-graded.
- **Detection patterns are grep-able.** Each rule's detection column is a `grep -rnE` pattern that the audit method can run directly, matching the existing catalogs. Structural rules (e.g., use-after-free requiring cross-statement reasoning) are documented in a Structural Rules section with concrete checkable criteria, consistent with how rust.md handles `BUG-003`/`PERF-001`.
- **Dockerfile changes are additive.** The four packages are appended to the existing apt-get line, and the assertion is added after the Ruby assertion, matching the established pattern. No reordering of existing layers.
- **Fixture tests use `node:test` + `assert`.** The project's test runner is `node --test`; the fixture test reads the C/C++ fixture files and asserts the catalog produces the expected findings, following the conventions in `tests/unit/`.

## Risks / Trade-offs

- [Detection patterns may not catch every C/C++ defect] → The catalog documents structural rules with explicit criteria; the fixture test verifies the patterns that are grep-able. Static analyzers (clang-tidy, cppcheck) are installed for deeper analysis, but the deterministic catalog is the audit contract.
- [Adding packages increases image size] → The packages are small and required for the capability; no version pinning keeps the image aligned with Debian stable.
- [Fixture test could be brittle if patterns change] → The test asserts against the catalog's own detection patterns; keep the fixture and catalog in sync.

## Migration Plan

- No data migration. The change is additive to the Dockerfile and the review-code skill. Rollback is a revert of the feature branch.

## Open Questions

- None.
