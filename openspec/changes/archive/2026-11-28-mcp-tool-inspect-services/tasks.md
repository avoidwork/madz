# Tasks

## 1. Implement the mcp tool

- [x] 1.1 Create `src/tools/mcp/index.js` exporting `mcpImpl` and an `mcp` tool via `@langchain/core/tools` `tool()`, with a Zod schema accepting an optional `server` name filter, and verify the module imports cleanly
- [x] 1.2 Implement `mcpImpl` to read `config.mcp`, enumerate configured servers, surface transport/command/url/headers/authProvider/agents, and list each server's discovered tools via the adapter (matching on the `<server>_` prefix), and verify the unit test for enumeration passes
- [x] 1.3 Add JSDoc with `@param` and `@returns` to all public functions and verify lint passes

## 2. Register the tool

- [x] 2.1 Add `mcp` to `TOOL_PERMISSIONS` and `TOOLS` in `src/tools/index.js` and verify the module loads
- [x] 2.2 Add a dynamic-registration `case "mcp"` block in `src/tools/index.js` (mirroring the `skill` case) that injects `config.mcp` and the adapter into runtime options, and verify the integration test for registration passes

## 3. Tests

- [x] 3.1 Add `tests/unit/tools/mcp.test.js` covering schema validation and enumeration logic (no servers, filter, zero tools) and verify it passes
- [x] 3.2 Add `tests/integration/tools/mcp.test.js` covering end-to-end behavior with configured servers and discovered tools and verify it passes

## 4. Verification

- [x] 4.1 Run `npm run test`, `npm run lint`, and `npm run coverage` and verify all pass

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
