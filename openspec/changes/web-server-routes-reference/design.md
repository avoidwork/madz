# Design

## Context

Docs-only change (issue #2916). The consolidated web server serves four route families
on one port; the docs describe them in scattered prose. This change adds one
consolidated reference section. No behavior changes.

## Decisions

### 1. Home: extend docs/WEB_STREAMING.md

The issue prefers extending WEB_STREAMING.md unless the table exceeds its scope. The
doc already owns the AG-UI endpoint table, the `POST /agui/stream` contract, and the
web streaming layer; the README's Document Map already lists "sandbox API" under its
coverage. A ~18-row table plus an auth-model subsection fits comfortably. A separate
docs/WEB_ROUTES.md would fragment the web docs. Decision: new "Web Server Routes"
section in WEB_STREAMING.md, placed after the existing "Endpoints" section.

### 2. Table shape

Columns: Path | Method | Family | Purpose | Auth | Enabled by. Rows grouped by family
in dispatch order (sandbox API intercept → AG-UI → Agent Protocol → static/WS), one
row per path+method. CORS preflight (OPTIONS) rows included for completeness since
they are real served paths.

### 3. Auth column semantics

- `Origin check` — WebSocket upgrades only (webRelay.allowedOrigins).
- `Path validation` — sandbox path resolution against sandbox.paths (/file, /diff).
- `CORS allowlist` — AG-UI and Agent Protocol set CORS headers from their
  allowedOrigins; for AG-UI this is the ONLY access control (no token auth).
- `Bearer` — Agent Protocol token auth when webRelay.agentProtocol.auth is configured
  (apiKey / apiKeys / jwtSecret HS256); role and ownership notes in the auth-model
  prose, not the table cell.
- `None` — /ok and /agui/health only.

### 4. Corrections vs. the issue sketch (verified against handlers)

- Include `GET /api/sandbox/diff` (missing from sketch).
- Static `/` auth is `None` (origin check applies to WS upgrades only).
- `/threads` is POST-only (no GET list route in handleThreads).
- Add `OPTIONS /agui`, OPTIONS preflight for Agent Protocol paths,
  `GET /runs/{id}/status`, `GET|POST /threads/{id}/state`.

### 5. Cross-links

- docs/README.md: extend the WEB_STREAMING.md descriptions in both tables to mention
  the consolidated routes reference.
- docs/CONFIGURATION.md: add a link in the Consolidated Web Server section prose.
- WEB_STREAMING.md: link the new section from the existing Endpoints section.

## Risks

- Doc drift as routes change — mitigated by naming the handler source files in the
  section intro so future route changes have an obvious doc to update.