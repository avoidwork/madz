# Tasks

## 1. Registry: parse and surface include_tools

- [x] 1.1 Parse `metadata.include_tools` from skill frontmatter in the registry and expose it on the registered skill; verify with a unit test that a skill declaring `include_tools` exposes the declared tool list
- [x] 1.2 Surface the parsed `include_tools` on the `skill` tool's `load` action result in `loadSkillImpl`; verify with a unit test that loading a skill with declared tools returns the tool list and a skill without returns an empty list

## 2. Middleware: disclose and gate declared tools

- [x] 2.1 Extend `createSkillsMiddleware` in `src/agent/skillsMiddleware.js` to track skill loads and disclose declared tools to the next model call, gating them at call time via `wrapToolCall`; verify with a unit test that a skill load triggers disclosure
- [x] 2.2 Add `pinnedSkills` support and a `beforeModel` reload path; verify with a unit test that pinned skills are disclosed and `beforeModel` reloads skill tools
- [x] 2.3 Verify the middleware is correctly wired in `src/agent/deepAgents.js` and the application starts without crashing

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
