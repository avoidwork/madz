# Design

## Context

See proposal.md - Why. The recursive remap is duplicated in `src/tools/json/index.js` (lines 59-89) and `src/tools/yaml/index.js` (lines 55-84), with a simpler copy in `src/tools/data/index.js` (lines 67-75). `src/tools/common.js` is the established shared location for tool-layer helpers.

## Goals / Non-Goals

**Goals:**
- Provide a single `applyMapping(data, rules)` in `src/tools/common.js` that is behavior-identical to the json/yaml transform logic.
- Refactor all three tools to delegate to it.
- Preserve the existing validation contract and error messages exactly.

**Non-Goals:**
- No behavior change to any action.
- No change to filter/access/parse/serialize logic.

## Decisions

### Decision 1: `applyMapping` operates on parsed data, not strings

The json and yaml tools differ only in their parse step (`JSON.parse` vs `js-yaml load`). The shared helper therefore takes already-parsed `data` and the parsed `rules` object, and returns the transformed data. Each tool keeps its own parse step and its own error messages for parse failures.

- **Alternative considered:** Have the helper accept raw strings and parse internally. Rejected: it would couple the helper to both JSON and YAML parsing and duplicate the parse-error handling that already differs per tool.

### Decision 2: Preserve the exact remap semantics

The helper reproduces the json/yaml transform closure verbatim:
- For each `[newKey, oldKey]` in `rules`:
  - If `oldKey` is a string and `oldKey in obj`, set `result[newKey] = transform(obj[oldKey])`.
  - Else if `oldKey` is a non-null object, treat as nested mapping: for each `[nestedNew, nestedOld]`, if `nestedOld` is a string, resolve it as a dot-path against `obj`, and set `result[nestedNew] = transform(val)` only when `val !== undefined`.
- Arrays are mapped recursively; null/undefined and primitives pass through unchanged.

This guarantees byte-identical behavior for all existing json/yaml test cases.

### Decision 3: Data tool adopts the shared helper

The data tool's `jsonToCsv` mapping step is flatter (no nested dot-path, uses `hasOwnProperty`). Its semantics are a subset of the shared helper's flat-remap behavior. Adopting `applyMapping` per record preserves the `Invalid mapping JSON` error message and the existing `toString` non-own-property test behavior (the shared helper uses `oldKey in obj`, which is false for inherited `toString` on a plain object, so the key is skipped — matching the data tool's `hasOwnProperty` behavior for that case).

### Decision 4: Prototype-pollution safety

The remap writes to `result[newKey]` where `newKey` comes from user-supplied rules. A rule key of `__proto__` or `constructor` would write to the result object's prototype. The existing code already has this exposure; the shared helper preserves current behavior. To harden consistently, guard against `__proto__` and `constructor` keys by skipping them (they cannot be meaningful mapping targets). This is a strict hardening that does not change behavior for any legitimate mapping key.

## Risks / Trade-offs

- [Risk: Behavior drift between the shared helper and the original closures] → Mitigation: reproduce the closure verbatim and rely on the existing json/yaml test suites (which cover flat, nested, null/undefined, array, and missing-key cases) to catch any drift.
- [Risk: Data tool semantics differ subtly from json/yaml] → Mitigation: the data tool's mapping is a strict subset; verify its existing tests (including the `toString` non-own-property test) pass unchanged.
- [Risk: Prototype-pollution via `__proto__`/`constructor` rule keys] → Mitigation: skip these keys in the shared helper; add a unit test asserting they are not written to the result.

## Migration Plan

No runtime migration. The change is internal to the tool layer; all three tools keep their public names and schemas.

## Open Questions

None.
