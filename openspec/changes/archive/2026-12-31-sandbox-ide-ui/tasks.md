# Tasks

## 1. Backend: Event Bus and File Operation Tracking

- [x] 1.1 Create `src/web/sandboxEvents.js` — EventEmitter-based event bus with `emit`, `on`, `off` methods and typed event constants (FILE_READ, FILE_WRITE, FILE_DELETE, FILE_CREATE)
- [x] 1.2 Modify `src/tools/file/index.js` — emit file operation events on the sandbox event bus after successful read/write/delete/mkdir operations, including relative path and timestamp

## 2. Backend: Sandbox API Routes

- [x] 2.1 Create `src/web/sandboxApi.js` — implement `GET /api/sandbox/files` endpoint that returns a recursive file tree (excluding .git, node_modules) with path validation via pathResolver
- [x] 2.2 Add `GET /api/sandbox/file?path=<relative>` endpoint — returns file content with MIME detection, validates path, returns 403/404 appropriately
- [x] 2.3 Add `GET /api/sandbox/diff?path=<relative>` endpoint — generates unified diff via `git diff` against HEAD, validates path, returns empty diff for unmodified files

## 3. Backend: WebSocket Sandbox Endpoint

- [x] 3.1 Modify `src/web/sshServer.js` — add `/ws/sandbox` WebSocket upgrade handler with origin validation, subscribe to sandbox event bus, broadcast events as JSON to connected clients
- [x] 3.2 Mount sandbox API routes in the web server initialization (integrate sandboxApi into the request handler)

## 4. Frontend: Sandbox IDE Page

- [x] 4.1 Create `web/sandbox.html` — three-panel layout with CSS Grid, resizable dividers, file tree container, code viewer container, chat placeholder
- [x] 4.2 Create `web/sandbox.css` — panel styles, file tree styling, code viewer with line numbers, diff color coding (green/red backgrounds), responsive breakpoints
- [x] 4.3 Create `web/sandbox.js` — ES module that fetches file tree from API, renders tree with expand/collapse, handles file selection, loads file content, implements diff parsing and rendering, connects to sandbox WebSocket for real-time updates

## 5. Frontend: View Mode Integration

- [x] 5.1 Modify `web/index.html` — add view mode toggle button and URL parameter handling (`?mode=sandbox`) to switch between terminal and sandbox IDE views

## 6. Testing

- [x] 6.1 Create `tests/unit/web/sandboxEvents.test.js` — test event bus emit/on/off and event constants
- [x] 6.2 Create `tests/unit/web/sandboxApi.test.js` — test API route handlers with mocked filesystem and pathResolver
- [x] 6.3 Create `tests/unit/web/sandboxWebSocket.test.js` — test WebSocket endpoint connection, origin validation, and event broadcasting