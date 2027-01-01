# Tasks

## 1. Documentation

- [x] 1.1 Add a "Web Server Routes" section to docs/WEB_STREAMING.md (after "Endpoints") with the consolidated route table (Path, Method, Family, Purpose, Auth, Enabled by), grouped by family, every row verified against src/web/sshServer.js, src/web/sandboxApi.js, src/web/aguiServer.js, src/agentProtocol/server.js — including /api/sandbox/diff, OPTIONS preflights, GET /runs/{id}/status, and GET|POST /threads/{id}/state.
- [x] 1.2 Add an "Auth model" subsection to the new section: origin checks for WebSocket upgrades, CORS allowlists for AG-UI/Agent Protocol, Bearer auth (apiKey / apiKeys / HS256 jwtSecret under webRelay.agentProtocol.auth) with viewer/member/admin roles and thread ownership, unauthenticated only for /ok and /agui/health.
- [x] 1.3 Cross-link: docs/README.md (Where to Start + Document Map rows for WEB_STREAMING.md), docs/CONFIGURATION.md (Consolidated Web Server section), and an internal link from WEB_STREAMING.md's Endpoints section.

## 2. Verification

- [x] 2.1 Confirm every table row matches a real handler (path, method, toggle); confirm all relative links resolve.
- [x] 2.2 Run `npm run lint` (docs-only; oxfmt/oxlint should be a no-op on markdown) and confirm it passes.