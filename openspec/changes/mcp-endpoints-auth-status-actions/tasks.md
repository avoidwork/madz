# Tasks

## 1. Extend the mcp tool schema and dispatch

- [ ] 1.1 Extend `McpToolSchema` `action` enum to `["list", "tokens", "endpoints", "auth", "status"]` and update `superRefine` to require `server` for `endpoints`, `auth`, and `status` (in addition to `tokens`). Verify the schema tests in `tests/unit/tools/mcp.test.js` pass.
- [ ] 1.2 Add `mcpEndpointsImpl`, `mcpAuthImpl`, and `mcpStatusImpl` and dispatch them in `mcpImpl`. Verify the new action dispatch works via unit tests.

## 2. Implement the endpoints action

- [ ] 2.1 Implement `mcpEndpointsImpl` to fetch `/.well-known/oauth-authorization-server` (falling back to `/.well-known/openid-configuration`) for a named server, validate the discovery URL is within the server's origin (SSRF guard), and validate the response shape. Verify unit tests cover RFC 8414 resolution, OIDC fallback, off-origin rejection, and malformed response.

## 3. Implement the auth action

- [ ] 3.1 Implement `mcpAuthImpl` to orchestrate the OAuth lifecycle for a named server by reusing the provider's `refreshTokens`, `redirectToAuthorization`, and `saveTokens` primitives. Verify unit tests cover refresh-on-expired, flow-when-no-token, and no-flow-when-valid.

## 4. Implement the status action

- [ ] 4.1 Implement `mcpStatusImpl` to derive and report auth state from the token store (reusing the `tokens` logic), mapping to `authenticated` / `expired` / `no-token`. Verify unit tests cover all three flow states.

## 5. Wire provider instances into the mcp tool

- [ ] 5.1 In `src/tools/index.js`, collect the constructed provider instances into a `mcpProviders` map keyed by server name and pass it into the `mcp` tool's runtime options. Verify the `mcp` tool receives the provider map.

## 6. Tests and docs

- [ ] 6.1 Add unit tests for `endpoints`, `auth`, and `status` in `tests/unit/tools/mcp.test.js` covering edge cases (missing discovery endpoint, expired token, no token, malformed discovery response). Verify `npm run test` passes.
- [ ] 6.2 Document the `endpoints`, `auth`, and `status` actions in `docs/FEATURES.md` (OAuth2 section). Verify the documented actions are present.

## Workflow follow-up

- Run `npm run lint`, `npm run test`, and `npm run coverage`.
- Archive the change after review.
