# Tasks

## 1. Backend Registry Module

- [x] 1.1 Create `src/agent/backendRegistry.js` exporting: `BackendProtocolSchema` (Zod: `{ name: z.string().min(1), type: z.string().min(1), create: z.function() }`), `BackendRegistryError` (extends Error, code `EBACKENDREG`), `createRegistry()` returning an object with `register(name, factory)`, `get(name)`, `has(name)`, `resolve(name, config)`. `register` validates name against `/^[a-zA-Z0-9_-]+$/`, rejects duplicates, validates the factory's return shape against the protocol schema. `resolve` calls the factory with config and returns the backend instance. Export a module-level singleton `backendRegistry`. Verify: `node --test tests/unit/agent/backendRegistry.test.js` passes.

## 2. Unit Tests

- [x] 2.1 Create `tests/unit/agent/backendRegistry.test.js` covering: valid registration, duplicate rejected, invalid name rejected (path traversal), non-conforming factory rejected, resolve calls factory with config, resolve propagates factory errors, get returns null for unknown, has returns boolean. Verify: `node --test tests/unit/agent/backendRegistry.test.js` passes.

## 3. Lint and Verification

- [x] 3.1 Run `npm run lint` and `node --test tests/unit/agent/`. Confirm no errors.