# Tasks

## 1. Config Schema

- [x] 1.1 Add `providers` section to `SandboxScopeSchema` in `src/config/schemas/sandbox.js`: `{ default: z.string().default("local"), e2b: z.object({ apiKey: z.string().default("") }).prefault({}), daytona: z.object({ apiKey: z.string().default("") }).prefault({}), modal: z.object({ tokenId: z.string().default(""), tokenSecret: z.string().default("") }).prefault({}) }`. Verify: `node --test tests/unit/config/schemas/sandbox.test.js` passes.

## 2. Provider Interface and Registry

- [x] 2.1 Create `src/sandbox/providers/index.js` exporting `SandboxProviderRegistry` class with `register(name, provider)`, `get(name)`, `has(name)`, and `resolveDefault()`. `register` validates the provider implements `exec`, `read`, `write`, `destroy` (all functions); throws on duplicate name or missing methods. `resolveDefault()` returns the provider for the configured default name or throws if not found. Verify: `node --test tests/unit/sandbox/providers.test.js` passes.

## 3. Local Provider

- [x] 3.1 Create `src/sandbox/providers/local.js` exporting `createLocalProvider()` which returns an object implementing the four-method interface. `exec` delegates to `restrictedProcess` (import from the process tool's internals or a shared utility). `read`/`write` delegate to `node:fs/promises`. `destroy` is a no-op. Verify: `node --test tests/unit/sandbox/providers.test.js` passes.

## 4. Unit Tests

- [x] 4.1 Create `tests/unit/sandbox/providers.test.js` covering: valid provider registration, duplicate name rejected, missing method rejected, get returns null for unknown, resolveDefault returns local provider, resolveDefault throws for unknown default. Verify: `node --test tests/unit/sandbox/providers.test.js` passes.

## 5. Lint and Verification

- [x] 5.1 Run `npm run lint` and `node --test tests/unit/sandbox/ tests/unit/config/schemas/`. Confirm no errors.