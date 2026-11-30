# Design

## Context

See proposal.md - Why. `LangChainOAuthClientProvider.refreshTokens` (src/mcp/authProvider.js) currently hardcodes `client_secret_post`, sending `client_id`/`client_secret` in the body. The `@modelcontextprotocol` SDK's `refreshAuthorization`/`executeTokenRequest` select the method via `selectClientAuthMethod`, preferring `client_secret_basic`. This design makes the custom refresh path mirror that negotiation.

## Goals / Non-Goals

**Goals:**
- Negotiate the client auth method in `refreshTokens` using the SDK's `selectClientAuthMethod`.
- Support `client_secret_basic` (Authorization: Basic header), `client_secret_post` (body), and `none` (public client).
- Preserve existing refresh behavior (no-op without refresh_token / when not expired, persist rotated tokens, return false on failure).

**Non-Goals:**
- No change to the SDK's `auth` lifecycle or `mcpAuthImpl` orchestration.
- No change to the `@modelcontextprotocol` dependency.
- No change to the token store format.

## Decisions

**Decision: Reuse the SDK's `selectClientAuthMethod` rather than reimplementing negotiation.**
The SDK exports `selectClientAuthMethod(clientInformation, supportedMethods)` from `@modelcontextprotocol/client`. Reusing it guarantees the refresh path stays consistent with the SDK's own negotiation and avoids drift. Alternative (reimplementing the priority logic inline) was rejected as it duplicates SDK logic and can diverge.

**Decision: Build client information from `_clientInformation` when present, else from `options`.**
Dynamic registration stores client info via `saveClientInformation` (including `token_endpoint_auth_method`). When present, use it; otherwise fall back to `{ client_id: options.clientId, client_secret: options.clientSecret }`. This mirrors how the SDK derives client information.

**Decision: Determine supported methods from server metadata.**
The provider does not currently retain discovery metadata. The supported-methods list is derived from the client information's `token_endpoint_auth_method` hint when present; otherwise pass an empty list, which makes `selectClientAuthMethod` default to `client_secret_basic` for confidential clients (matching the SDK's RFC 8414 default) and `none` for public clients.

**Decision: Apply the selected method with the same primitives as the SDK.**
- `client_secret_basic`: set `Authorization: Basic <btoa(client_id:client_secret)>` header; do not add `client_secret` to the body.
- `client_secret_post`: add `client_id`/`client_secret` to the body.
- `none`: add only `client_id` to the body.

## Risks / Trade-offs

- [Behavior change: default for a confidential client with no DCR hint becomes `client_secret_basic`] → This is the intended fix and matches the SDK; servers that previously accepted `client_secret_post` also support Basic per RFC 6749 §2.3.1.
- [`btoa` requires Latin-1-safe input] → OAuth client secrets are typically ASCII; this matches the SDK's own `applyBasicAuth` implementation.
- [No retained discovery metadata for `token_endpoint_auth_methods_supported`] → The client-information hint is used when available; otherwise the RFC default applies. A future enhancement could retain discovery metadata, but it is out of scope here.
