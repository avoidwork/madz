# Custom Backend Template

A copy-paste starting point for implementing a custom madz storage backend
that conforms to the public `BackendProtocolV2` interface.

## What's here

- `myBackend.js` — a fully commented, in-memory `BackendProtocolV2`
  implementation (`MemoryBackend`) with a `createBackend()` factory export.

## Register the backend

Copy `myBackend.js` into your project (e.g. `backends/myBackend.js`), then add
a `backends` section to `config.yaml`:

```yaml
backends:
  mine:
    module: ./backends/myBackend.js
    route: /mine/
```

- `module` — path to the backend module. Must resolve to an existing file
  inside an allowed directory (the project root by default). Paths that
  escape the allowlist are rejected before import.
- `route` — the path prefix served by this backend. Must start with `/` and
  must not be `/` (reserved for the default backend) or collide with a
  built-in route such as `/memories/`.
- `enabled` — optional, defaults to `true`. Set `false` to keep the entry
  without loading it.

The module must export either a `createBackend(entry)` factory or a default
export that is a backend instance. madz validates the backend at startup:
all required methods (`ls`, `read`, `readRaw`, `write`, `edit`, `grep`,
`glob`; `delete` optional) must exist, and a write/read smoke round trip must
return structured result objects. Invalid backends are logged and skipped —
they never crash startup.

See `docs/BACKENDS.md` for the full protocol reference.

## Security expectations

- **Own credentials.** This backend manages its own credentials. madz never
  reads, stores, or logs them. If your storage system needs credentials,
  obtain them inside the backend (e.g. from your own environment variables).
- **Allowed directories.** The module path must live inside an allowed
  directory. madz rejects traversal and out-of-allowlist paths before import
  and uses dynamic `import()` only — never `eval`.
- **Sandboxing.** Operations on custom routes flow through the same
  policy-hook wrapper and CompositeBackend path semantics as built-in
  backends. No new privileged execution path is introduced.