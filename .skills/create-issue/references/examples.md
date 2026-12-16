# Examples

> **Load this reference when:** you want a worked example of the full `create-issue` workflow, or when you need to see how a typical fix or broad-scope feature issue is synthesized end-to-end. The main SKILL.md keeps the workflow concise; this file holds the illustrative examples.

## Example

```
User: create-issue the TUI hangs when the user types a very long command and presses enter

Agent: Categorizing... This is a fix — the TUI should handle long input gracefully.

Synthesizing title: fix: TUI hangs on long command input

Filling bug_report template...
  Summary: The TUI freezes when a user enters a command exceeding a certain length and presses Enter.
  Reproduction: 1. Start madz TUI 2. Type a very long command (e.g., 500+ characters) 3. Press Enter
  Expected: The command is processed or truncated gracefully.
  Actual: The TUI becomes unresponsive and requires a force quit.
  Root Cause: Unknown — audit required
  Testing: Add regression test for long input in src/tui/inputPanel.test.js
  Security: Input validation prevents buffer overflow and DoS

Creating issue...
Created issue #256: fix: TUI hangs on long command input
URL: https://github.com/avoidwork/madz/issues/256

Auditing codebase...
  Found input handler in src/tui/inputPanel.ts:87 — no length validation before dispatch.
  Related: src/tui/provider.ts handles command dispatch but assumes valid input.

Updating issue with audit findings and fix steps...

Created issue #256: fix: TUI hangs on long command input
URL: https://github.com/avoidwork/madz/issues/256
Category: fix
Audit: Root cause in src/tui/inputPanel.ts:87 — no length validation before dispatch
Fix: 5 steps provided — locate bug, add validation, handle error, add test, verify
```

## Example — Broad Scope (Split Recommended)

```
User: create-issue add Google Docs, Sheets, Drive, Word, Excel, and OneDrive integration

Agent: Categorizing... This is a feat — new capability.
Scope judgment: Bundles 6 distinct API integrations. Recommend splitting.

Synthesizing title: feat: add Google Workspace / Microsoft 365 API integration

Filling feature_request template...
  Summary: Add tools for interacting with Google Workspace (Docs, Sheets, Drive) and Microsoft 365 (Word, Excel, OneDrive) via their respective APIs.
  Motivation: Real office workflows live in cloud productivity suites — users need to create, edit, and manage documents in these platforms directly.
  Proposed Solution: Create API integration tools for Google Docs, Sheets, Drive, Microsoft Word, Excel, and OneDrive.
  Dependencies: googleapis (v144.x), @microsoft/microsoft-graph-client (v3.x), google-auth-library (v9.x), @azure/identity (v4.x), better-sqlite3 (v11.x)
  Testing: Unit tests with mocked OAuth, integration tests with sandbox environments, edge cases for large docs and rate limits
  Security: Encrypted token storage, least-privilege scopes, rate limiting, PII handling

Creating issue...
Created issue #783: feat: add Google Workspace / Microsoft 365 API integration
URL: https://github.com/avoidwork/madz/issues/783

Auditing codebase...
  No existing cloud API tools found — this is a greenfield feature.
  Integration point: src/tools/index.js for tool registration.
  OAuth infrastructure: none exists yet — needs to be built first.

Updating issue with audit findings, dependencies, testing, security, and fix steps...

Created issue #783: feat: add Google Workspace / Microsoft 365 API integration
URL: https://github.com/avoidwork/madz/issues/783
Category: feat
Audit: Greenfield — no existing cloud API tools, OAuth infrastructure needed first
Split recommended: 6 APIs bundled — start with Google Docs + Sheets as MVP
Fix: 6 steps provided — create tool files, register, test, document, verify
```
