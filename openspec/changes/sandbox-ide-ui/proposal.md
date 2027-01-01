# Proposal

## Why

The madz web interface currently provides only a terminal view. Users cannot observe the agent's file operations (reads, writes, edits) in real-time through a visual interface. An IDE-like sandbox view would let users watch the agent work — seeing file changes as they happen, inspecting diffs, and navigating the workspace — making the agent's actions transparent and debuggable.

## What Changes

- Add a new sandbox IDE view mode to the web frontend with a three-panel layout (file tree, code/diff viewer, chat)
- Add HTTP API endpoints for sandbox file listing, file content retrieval, and diff generation
- Add a WebSocket-based real-time event stream for file operations (read/write/delete/create)
- Implement diff visualization with color-coded added/removed/modified lines
- Add view mode switching between terminal and sandbox IDE
- Emit file operation events from the file tool to feed the real-time stream

## Non-goals

- No new npm packages for MVP (vanilla JS, existing infrastructure)
- No rich diff-highlighting library (basic regex-based syntax highlighting only)
- No file editing from the browser (read-only observation)
- No multi-user sandbox isolation (single-user container model)

## Capabilities

### New Capabilities

- `sandbox-ide-view`: Three-panel IDE layout for observing agent file operations in real-time, including file tree navigation, code/diff viewing, and chat panel
- `sandbox-file-api`: HTTP API endpoints that resolve the sandbox workspace from thread metadata and expose file listings, file content, and unified diffs with path validation
- `sandbox-file-stream`: WebSocket-based real-time streaming of file operation events (read/write/delete/create) from the agent to the frontend

### Modified Capabilities

- `web-ssh-terminal`: Add view mode switching between terminal and sandbox IDE, and mount the sandbox WebSocket endpoint alongside the existing terminal relay

## Impact

- **Frontend:** New `web/sandbox.html`, `web/sandbox.js`, `web/sandbox.css` files; modified `web/index.html` for view toggle
- **Backend:** New `src/web/sandboxApi.js` (API routes), `src/web/sandboxEvents.js` (event bus); modified `src/web/sshServer.js` (WebSocket endpoint, API mounting)
- **Tools:** Modified `src/tools/file/index.js` to emit file operation events
- **Dependencies:** None (no new packages)
- **Security:** All file paths validated via `src/sandbox/pathResolver.js`; content sanitized before rendering; no credentials exposed to frontend