# Design

## Context

See proposal.md - Why. The recursive remap currently lives in three places: `src/tools/json/index.js` `transformJson` (lines 59-89), `src/tools/yaml/index.js` `transformYaml` (lines 55-84), and a weaker flat copy in `src/tools/data/index.js` `jsonToCsv` (lines 67-75). `src/tools/common.js` is the established shared location for cross-cutting tool utilities.

## Goals / Non-Goals

**Goals:**
- Provide a single `applyMapping(data, rules)` helper that reproduces the json/yaml recursive remap exactly (flat string remap, nested dot-path remap, element-wise array recursion, null/undefined passthrough).
- Refactor all three tools to delegate to it, preserving error-message parity.
- Harden key lookups against prototype pollution.

**Non-Goals:**
- No change to parse/serialize/filter/access logic.
- No change to tool schemas or public APIs.
- No new dependencies.

## Decisions

**Decision 1: Place `applyMapping` in `src/tools/common.js`.**
Rationale: `common.js` is the established shared module for cross-cutting tool helpers (path validation, ZIP extraction, format validation). Alternatives considered: having the yaml tool import the json tool's transform — rejected because cross-tool imports create coupling.

**Decision 2: `applyMapping` throws on invalid rules rather than returning an error object.**
The json/yaml tools already validate rules and return `{ ok: false, error: "Mapping must be an object with key-value pairs" }` before invoking the transform. The shared helper throws `Error("Mapping must be an object with key-value pairs")` on non-object rules; the callers catch it and return the same error message, preserving the existing contract. This keeps the helper pure and reusable.

**Decision 3: Use `Object.prototype.hasOwnProperty.call` for key lookups.**
The data tool's existing remap already uses `hasOwnProperty` to avoid reading inherited properties (e.g. `toString`). The shared helper adopts this for both flat and nested lookups, hardening against prototype pollution (`__proto__`, `constructor`) consistently across all three tools.

**Decision 4: The data tool's `jsonToCsv` adopts `applyMapping` per-record.**
Its current flat string-only remap is a strict subset of the shared helper. Adopting it yields identical rows for existing flat mappings while gaining nested-path support and non-object rejection. The `Invalid mapping JSON` error message is preserved by the caller.

## Risks / Trade-offs

- [Data tool mapping now rejects non-object rules] → This is a hardening improvement; existing tests only pass string mappings, so no regression.
- [Data tool mapping gains nested-path support] → A superset of prior behavior; no existing flat mapping is affected.
- [Error-message parity must hold] → Callers catch the helper's thrown error and return the exact existing message strings; covered by existing json/yaml/data tests.
- [Prototype-pollution hardening changes behavior for inherited keys] → The data tool already used `hasOwnProperty`; json/yaml previously used `in` (which reads inherited keys). This is a deliberate hardening; new tests assert `__proto__`/`constructor` do not pollute.
