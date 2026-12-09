# Design

## Context

See proposal.md — Why. The `api.allowlist` JSDoc comment in `src/config/schemas/api.js`
claims internal addresses are always blocked; `src/sandbox/urlFilter.js` disclaims topology
assumptions and has no built-in IP or hostname lists. `docs/GLOSSARY.md` and
`docs/THREAT_MODEL.md` already describe the real behaviour correctly.

## Goals / Non-Goals

**Goals:**
- Make the schema comment truthful about the security boundary.
- Confirm docs consistency with the shipped behaviour.

**Non-Goals:**
- Implementing SSRF blocking in `filterUrl` (separate feature per the issue).
- Any behavioural change whatsoever.

## Decisions

1. **Comment-only fix, exact wording from the issue.** The issue specifies the replacement
   comment verbatim; using it keeps the fix aligned with the acceptance criteria. Alternative
   considered: rewording freely — rejected, the issue's wording is already precise.
2. **No new tests.** The issue's testing strategy states a comment-only fix requires no tests;
   the existing suite and lint must still pass. Alternative considered: adding a docs-lint
   check — rejected as out of scope (YAGNI).
3. **Docs verified, not edited.** GLOSSARY.md and THREAT_MODEL.md already state internal
   addresses are reachable unless an allowlist excludes them; a grep confirms consistency.

## Risks / Trade-offs

- [Comment drift recurs] → The corrected comment names the actual mechanism (allowlist) and
  the actual gap (internal addresses not blocked), so future readers see the real boundary.
- [Someone assumes SSRF protection was added] → The comment explicitly says internal
  addresses are NOT blocked by default.
