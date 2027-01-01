# Design

## Context

The madz web interface currently serves a terminal-only view via `src/web/sshServer.js` using woodland for static files and a WebSocket relay for PTY access. The sandbox system (`src/sandbox/pathResolver.js`) provides robust path validation with symlink resolution. The file tool (`src/tools/file/index.js`) performs all file operations and already has access to the sandbox configuration. The frontend is vanilla JS with xterm.js as the only vendor dependency.

## Goals / Non-Goals

**Goals:**
- Provide real-time visibility into agent file operations through an IDE-like interface
- Maintain security boundaries (path validation, XSS prevention, no credential exposure)
- Use existing infrastructure (WebSocket, woodland, pathResolver) without new dependencies
- Keep the terminal view fully functional and unaffected

**Non-Goals:**
- File editing from the browser (read-only observation)
- Rich syntax highlighting via external libraries
- Multi-user sandbox isolation
- Virtual scrolling for very large file trees (future optimization)

## Decisions

### 1. Separate API module (`src/web/sandboxApi.js`)

**Decision:** Create a dedicated module for sandbox API routes rather than adding them to `sshServer.js`.

**Rationale:** Single responsibility — the SSH server handles terminal relay; the sandbox API handles file operations. This keeps each module focused and testable in isolation. The SSH server mounts the sandbox API routes during initialization.

**Alternative considered:** Adding routes directly to sshServer.js. Rejected because it would bloat the already 200-line module and mix concerns.

### 2. Event bus pattern (`src/web/sandboxEvents.js`)

**Decision:** Use a Node.js EventEmitter as a shared event bus between the file tool and the WebSocket broadcaster.

**Rationale:** Decouples the file tool from the WebSocket layer. The file tool emits events; the sandbox WebSocket handler subscribes. This avoids tight coupling and allows future consumers (e.g., logging, metrics) to subscribe independently.

**Alternative considered:** Direct callback injection. Rejected because it would require the file tool to know about WebSocket infrastructure.

### 3. Separate WebSocket endpoint (`/ws/sandbox`)

**Decision:** Add a new WebSocket path for sandbox events rather than multiplexing on the existing `/ws` terminal endpoint.

**Rationale:** The terminal WebSocket carries binary PTY data; the sandbox WebSocket carries JSON events. Separating them avoids protocol confusion and allows independent connection lifecycle management.

**Alternative considered:** Multiplexing with message type prefixes. Rejected because binary/text mixing on the same connection complicates the client.

### 4. Vanilla JS frontend with ES modules

**Decision:** Build the sandbox IDE as a standalone HTML page with ES module JavaScript, no build step.

**Rationale:** Consistent with the existing frontend approach (xterm.js loaded as ES module). No bundler complexity. The page is served as a static file by woodland.

**Alternative considered:** React/Vue SPA. Rejected for MVP — adds build complexity and dependencies.

### 5. Diff generation via `git diff`

**Decision:** Use the `git diff` command (via child_process) to generate unified diffs against HEAD.

**Rationale:** Git is already available in the container. Produces standard unified diff format. No need to implement diff algorithm from scratch.

**Alternative considered:** Custom diff algorithm in JS. Rejected — git diff is battle-tested and produces familiar output.

### 6. Path sanitization via existing pathResolver

**Decision:** All API endpoints validate paths through `resolvePath()` from `src/sandbox/pathResolver.js`.

**Rationale:** Already handles symlink resolution, negative rules, directory traversal, and fail-closed semantics. Reusing it ensures consistent security posture.

## Risks / Trade-offs

- **Large file trees:** No virtualization for MVP. Mitigated by excluding `.git`/`node_modules` and capping at 1000 entries (matching the file tool's `MAX_LIST_ENTRIES`).
- **Event flooding:** Bulk file operations could flood the WebSocket. Mitigated by batching events with a 100ms debounce window.
- **Git dependency:** Diff requires the workspace to be a git repo. If not, the diff endpoint returns an empty diff gracefully.
- **XSS surface:** File content rendering is the primary XSS vector. Mitigated by using `textContent` exclusively and escaping all dynamic content.