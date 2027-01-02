# Tasks

## 1. Implement JWT auth mode

- [x] 1.1 Extend `createTransportAuthenticate()` in `src/engine/transportAuth.js` to resolve JWT configuration (JWKS URI, audience, issuer) from environment variables at call time, and verify the Bearer token against the JWKS endpoint using `jose` (`createRemoteJWKSet`, `jwtVerify`) with audience and issuer enforcement. Verify the existing `apikey` and `none` (dev) modes still pass their tests.
- [x] 1.2 Add unit tests to `tests/unit/engine/transportAuth.test.js` covering valid JWT acceptance, audience mismatch rejection, issuer mismatch rejection, invalid signature rejection, and missing header rejection. Verify `npm test -- tests/unit/engine/transportAuth.test.js` passes.

## 2. Verification

- [x] 2.1 Run the transport-related tests (`tests/unit/engine/transport.test.js`, `tests/unit/engine/transportAuth.test.js`, `tests/unit/engine/transport-startup.test.js`) and verify they pass.
- [x] 2.2 Run `npm run lint` and verify it passes.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
