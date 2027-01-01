# Proposal

## Why

The consolidated woodland-based web server (PR #2915) serves four route families on one port — SSH terminal relay, sandbox IDE, AG-UI, and Agent Protocol — but their paths are documented only in scattered prose. The AG-UI routes appear in docs/WEB_STREAMING.md, the `/ws` WebSocket route is mentioned in docs/CONFIGURATION.md, and the sandbox API routes (`/api/sandbox/*`) and most Agent Protocol routes (`/runs/*`, `/threads/*`, `/assistants`, `/store/*`, `/ok`) are not documented as a route table anywhere. Operators and frontend integrators have no single authoritative list of what the server exposes (issue #2916).

## What Changes

- Extend docs/WEB_STREAMING.md with a new "Web Server Routes" section: a consolidated table of every HTTP and WebSocket path served by the webRelay server, grouped by route family, with columns Path, Method, Family, Purpose, Auth, Enabled by. Every row is verified against the actual handlers (`src/web/sshServer.js`, `src/web/sandboxApi.js`, `src/web/aguiServer.js`, `src/agentProtocol/server.js`, `src/agentProtocol/auth.js`) — including routes the issue's sketch missed (`/api/sandbox/diff`, `OPTIONS /agui`, `GET /runs/{id}/status`, `GET|POST /threads/{id}/state`) and correcting two sketch inaccuracies (static `/` has no origin check; `/threads` is POST-only).
- Add an "Auth model" subsection: origin checks for WebSocket upgrades, CORS allowlists for AG-UI and Agent Protocol, Bearer token (API key or HS256 JWT under `webRelay.agentProtocol.auth`) with viewer/member/admin roles for Agent Protocol, unauthenticated only for `/ok` and `/agui/health`.
- Cross-link the section from docs/README.md (Where to Start + Document Map) and docs/CONFIGURATION.md (Consolidated Web Server section).

Home decision: extend docs/WEB_STREAMING.md rather than creating docs/WEB_ROUTES.md — the doc already covers the AG-UI endpoints and web streaming layer, and the table fits its scope.

## Capabilities

### New Capabilities

None. This is a documentation-only change; no spec-level behavior changes.

### Modified Capabilities

None. No existing capability requirements change.

## Impact

- `docs/WEB_STREAMING.md` (modified) — new "Web Server Routes" section + auth model.
- `docs/README.md` (modified) — WEB_STREAMING.md descriptions mention the routes reference.
- `docs/CONFIGURATION.md` (modified) — link from the Consolidated Web Server section.

## Non-goals

- No runtime code changes; no `src/` or `tests/` changes.
- No new docs/WEB_ROUTES.md file.
- No changes to route behavior, auth, or config schemas.