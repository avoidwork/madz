# Tasks

## 1. Converge index.js

- [x] 1.1 Import `DEFAULT_INCLUDE`/`DEFAULT_EXCLUDE`/`getDefaultMaxFileSize()` from `src/vector/fileFilters.js` in `index.js` and replace the hardcoded arrays (lines 635-636), and verify the CLI indexing path applies the canonical defaults

## 2. Converge indexCode.js

- [x] 2.1 Import `DEFAULT_INCLUDE`/`DEFAULT_EXCLUDE`/`getDefaultMaxFileSize()` from `src/vector/fileFilters.js` in `src/tools/code/indexCode.js` and replace the hardcoded arrays (lines 68-79), and verify the tool path applies the canonical defaults

## 3. Reconcile config schema

- [x] 3.1 Reconcile `src/config/schemas/vector.js` default include/exclude to match the canonical constants (derive from them or match exactly), and verify the schema default equals the canonical constants

## 4. Verification

- [x] 4.1 Run the relevant test suite (vector, code tool, config schema) and lint, and verify all pass; update any test asserting the old drifted exclude list
