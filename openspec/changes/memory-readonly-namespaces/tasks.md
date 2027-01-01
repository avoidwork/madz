# Tasks

## 1. Configuration Schema

- [ ] 1.1 Add `namespaces` to `MemorySchema` in `src/config/schemas/memory.js`: `z.array(z.object({ path: z.string().min(1), readOnly: z.boolean() })).default([])`. Verify: `tests/unit/config/schemas/memory.test.js` gains cases for default `[]`, valid entries, and rejection of empty path / missing readOnly; `node --test tests/unit/config/schemas/memory.test.js` passes.

## 2. Enforcement Module

- [ ] 2.1 Create `src/memory/namespaces.js` exporting `ReadOnlyNamespaceError` (name `ReadOnlyNamespaceError`, code `EREADONLYNS`) and `assertWritableMemoryPath(absPath, namespaces, memoryDir)`: resolve `absPath` via `resolvePath` from `src/sandbox/pathResolver.js` (fail closed when unresolvable), match namespace rules by longest resolved prefix (ties by declaration order), throw when the winning rule is read-only; error message names the namespace only, never the resolved path. Empty namespaces short-circuit to allowed. Verify: new `tests/unit/memory/namespaces.test.js` covers write refused under read-only namespace, write allowed outside, read unaffected (guard not consulted for reads is exercised at the tool level), `../` traversal refused, symlink escape refused, non-existent namespace path enforced, overlapping namespaces (most specific wins), unresolvable path refused, empty namespaces no-op; `node --test tests/unit/memory/namespaces.test.js` passes.

## 3. Writer Enforcement

- [ ] 3.1 Wire the guard into `writeMemoryFile` in `src/memory/writer.js`: after resolving the target directory, check the target path against `loadConfig().memory.namespaces` before writing. Verify: `tests/unit/memory/writer.test.js` gains a case where a write under a read-only namespace rejects with `ReadOnlyNamespaceError` and no file is created; existing writer tests still pass.

## 4. Memory Tool Enforcement

- [ ] 4.1 Wire the guard into `memoryImpl` in `src/tools/memory/index.js` for the create, update, and delete actions: check the entry file path against the configured namespaces before performing the write; return `{ ok: false, error }` naming the namespace on refusal. Verify: `tests/unit/tools_memory.test.js` gains cases for create/update/delete refused under a read-only namespace and read/list succeeding under it; existing tool tests still pass.

## 5. Integration Verification

- [ ] 5.1 Run the scoped test set (`tests/unit/memory/namespaces.test.js`, `tests/unit/memory/writer.test.js`, `tests/unit/tools_memory.test.js`, `tests/unit/config/schemas/memory.test.js`), `npm run lint`, and confirm the application starts (`timeout 10 npm start` exits without crashing).