# Design

## Context

See proposal.md - Why. The MCP OAuth2 auth provider (`src/tools/mcp/authProvider.js`) currently implements a browser/PKCE flow and a non-interactive fallback. The device flow is the missing work: `prepareTokenRequest` returns `undefined` for non-browser flows, so the SDK falls back to `authorization_code` and never completes device auth against an MCP server's own authorization server.

## Goals / Non-Goals

**Goals:** Implement the device flow inside `prepareTokenRequest(scope)` for `flow: "device"`, reusing the existing device-flow primitives in `src/tools/poppy/oauth.js`. Pass the MCP server URL through so metadata can be discovered. Keep device flow opt-in.

**Non-Goals:** Changing the browser/PKCE flow or the non-interactive default. Adding new npm packages. Making device flow the default.

## Decisions

### Decision 1: Implement device flow in `prepareTokenRequest` (Option A)
The MCP SDK's `OAuthClientProvider` has no native device-code support; `prepareTokenRequest` is the documented grant-type extension point. The SDK's `fetchToken` prefers `prepareTokenRequest` over the `authorizationCode` argument, so returning device-code `URLSearchParams` from this hook lets the SDK exchange and call `saveTokens`. This is the chosen approach (Option A) per the issue.

### Decision 2: Reuse existing device-flow primitives
`src/tools/poppy/oauth.js` already exports `discoverMetadata` (RFC 8414 + RFC 9728), `requestDeviceCode`, and `pollDeviceToken`, plus the verification-URI host check. These are tested and directly reusable. No new npm packages required.

### Decision 3: Fail loudly when no device endpoint is advertised
When `flow: "device"` is configured but the discovered metadata does not advertise a `device_authorization_endpoint`, throw a clear, actionable error rather than silently falling back to `authorization_code`. This mirrors Hermes Agent's approach and avoids a confusing silent failure.

### Decision 4: Select the authorization server advertising the device endpoint
RFC 9728 protected-resource metadata can advertise multiple `authorization_servers`. When device flow is requested, select the authorization server that advertises the `device_authorization_endpoint` rather than naively picking the first one.

### Decision 5: Surface verification URI via a registered callback
The provider exposes a callback (defaulting to a clarify prompt or console print) that surfaces `verification_uri` + `user_code` to the user. This keeps the provider decoupled from the TUI/CLI while still surfacing the interactive step.

## Risks / Trade-offs

- [Device flow requires user interaction] → Surface the verification URI and user code via a registered callback so the user can complete authorization on a separate device.
- [No device endpoint advertised] → Fail loudly with a clear, actionable error; no silent fallback.
- [Verification-URI host mismatch phishing risk] → Reuse the existing verification-URI host check from `src/tools/poppy/oauth.js`.

## Migration Plan

No migration needed. Device flow is opt-in via `flow: "device"`; existing configs without it are unaffected.

## Open Questions

None.
