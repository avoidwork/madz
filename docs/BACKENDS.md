# Custom Backends (BackendProtocolV2)

madz supports third-party filesystem backends through the `BackendProtocolV2`
interface from `deepagents`. A custom backend lets you plug specialized storage
— S3, a database, an encrypted store, a virtual filesystem — into the agent's
file tools without touching madz internals.

## Registration

Register backends in `config.yaml` under the `backends` section:

```yaml
backends:
  mine:
    module: ./backends/myBackend.js   # path to your backend module
    route: /mine/                     # URL-style route prefix (required)
    enabled: true                     # optional, default true
```

Each entry needs:

| Field    | Required | Description                                        |
|----------|----------|----------------------------------------------------|
| `module` | yes      | Path to an ES module exporting a backend factory   |
| `route`  | yes      | Route prefix; must start with `/` and not be `/`   |
| `enabled`| no       | Set `false` to skip loading without deleting       |

The module must export either a `createBackend()` factory function or a default
backend instance. The registry loads modules at startup via dynamic `import()`.

## The BackendProtocolV2 Interface

A backend is an object implementing these methods. Every method is `async` and
returns a structured result object — never a bare string, and never a thrown
exception for expected failures (return `{ error: "..." }` instead).

### Required methods

| Method | Signature | Returns |
|--------|-----------|---------|
| `ls` | `ls(path)` | `{ entries: Array<{ name, path, isDirectory, size }> }` or `{ error }` |
| `read` | `read(path)` | `{ content: string }` or `{ error }` |
| `readRaw` | `readRaw(path)` | `{ content: string }` (binary-safe variant) or `{ error }` |
| `write` | `write(path, content)` | `{ path }` or `{ error }` |
| `edit` | `edit(path, oldText, newText)` | `{ path, occurrences }` or `{ error }` |
| `grep` | `grep(pattern, path?)` | `{ matches: Array<...> }` or `{ error }` |
| `glob` | `glob(pattern, path?)` | `{ entries: Array<...> }` or `{ error }` |

### Optional methods

| Method | Signature | Returns |
|--------|-----------|---------|
| `delete` | `delete(path)` | `{ path }` or `{ error }` |

### Lifecycle

1. **Startup** — the registry (`src/agent/backendRegistry.js`) validates each
   configured module path against the allowlist, imports it, and runs protocol
   validation (required-method checks plus a write/read smoke round trip on a
   namespaced probe path).
2. **Failure handling** — a backend that fails validation is logged and
   skipped; the rest of the system starts normally. madz never crashes because
   one custom backend is broken.
3. **Routing** — validated backends are merged into the `CompositeBackend`
   routing table. Built-in routes (`/context/`, `/memories/`, etc.) always take
   precedence: custom routes can never shadow them, and the reserved
   `/memories/` route is rejected outright.
4. **Runtime** — file tool calls matching a custom route are dispatched to your
   backend. Paths outside any custom route fall through to the default backend.

## Security Model

- **Own credentials.** Custom backends manage their own credentials. madz never
  reads, stores, transmits, or logs them. If your storage needs credentials,
  obtain them inside your backend module (e.g. from your own environment
  variables).
- **Path allowlisting.** The `module` path must resolve to an existing file
  inside an allowed directory (the project root by default). Paths that escape
  the allowlist — including `..` traversal — are rejected before import.
- **No arbitrary code beyond your module.** Only modules you explicitly
  configure are loaded. There is no discovery, no marketplace, no automatic
  loading from anywhere else.
- **Sandboxed operations.** Backend operations run through the same tool layer
  as built-in backends; path validation and the sandbox apply to what the agent
  can request, though your backend is responsible for how it stores data.

## Template

A commented in-memory implementation lives in `templates/backend/myBackend.js`
with registration instructions in `templates/backend/README.md`. Copy it,
rename, and register — it passes protocol validation out of the box.
