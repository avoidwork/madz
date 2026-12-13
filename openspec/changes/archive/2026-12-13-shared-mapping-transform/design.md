# Design

## Context

See proposal.md - Why. The recursive remap is duplicated across `src/tools/json/index.js` (transformJson), `src/tools/yaml/index.js` (transformYaml), and a flatter copy in `src/tools/data/index.js` (jsonToCsv). `src/tools/common.js` is the established shared location for cross-tool helpers.

## Goals / Non-Goals

**Goals:** Extract a single `applyMapping(data, rules)` into `tools/common.js`; have json/yaml call it after parsing; have data's `jsonToCsv` adopt it; preserve all existing behavior and error messages; add unit tests.

**Non-Goals:** No schema/API changes. No behavior change. No cross-tool imports.

## Decisions

**Decision 1: `applyMapping(data, rules)` signature.** The helper takes the already-parsed data object and the rules object, and returns the transformed data. It does NOT parse input strings — parsing stays in each tool (json uses `JSON.parse`, yaml uses `load`). This keeps the helper format-agnostic and avoids coupling it to any parser.

**Decision 2: Preserve the exact recursive semantics of json/yaml.** The shared helper implements the full recursive remap with nested dot-path support, matching the json/yaml behavior exactly:
- null/undefined passthrough
- non-object passthrough
- arrays mapped element-wise
- flat key remap (`newKey: "oldKey"`)
- nested dot-path remap (`newKey: { nestedNew: "a.b.c" }`)
- missing keys omitted

**Decision 3: Data tool adopts the helper.** The data tool's `jsonToCsv` mapping is flatter — it does a single-level key remap using `hasOwnProperty`, no recursion. `applyMapping`'s semantics are a superset: for a flat rule set applied to an array of flat objects, `applyMapping` produces the same rows. Verify this with tests. The data tool's validation of "JSON must contain objects for CSV conversion" stays in the data tool.

**Decision 4: Prototype-pollution safety.** The helper must not write to `__proto__`/`constructor` keys. Guard the `result[newKey] = ...` assignment so a rule key of `__proto__` or `constructor` cannot pollute the prototype. This hardens behavior consistently across all three tools.

**Alternatives considered:**
- yaml importing json's transform — rejected: cross-tool imports create coupling; `tools/common.js` is the established shared location.
- Keeping data tool's own flat mapping — rejected: leaves the third copy in place, defeating the DRY goal.

## Risks / Trade-offs

- [Data tool output drift] → The shared helper is a superset of the flat mapping; verify with existing data tool tests and new tests that CSV output is unchanged.
- [Prototype pollution regression] → Explicit guard on `__proto__`/`constructor` keys plus a dedicated test.
- [Behavior change in json/yaml transform] → The helper replicates the exact existing recursion; existing json/yaml tool tests must pass unchanged.

## Migration Plan

Pure refactor, no migration. Rollback = revert the PR.

## Open Questions

None.
