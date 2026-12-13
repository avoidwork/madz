# Design

## Context

See proposal.md - Why. The markdown-entry loader skeleton is duplicated in `memoryPanel.js`, `sessionsPanel.js`, and `systemPanel.js`. This is a pure refactor: no spec-level behavior change, so `skip_specs: true` is set. The design focuses on the hook's contract and how the two refactored panels preserve their existing behavior.

## Goals / Non-Goals

**Goals:**
- Provide a single `useMarkdownEntries(dir, transform)` hook that centralizes the cancelled-flag, `.md` filtering, `readdir` failure fallback, and per-file error skipping.
- Refactor `memoryPanel.js` and `sessionsPanel.js` to use it without changing their observable behavior.
- Add unit tests covering the hook's contract.

**Non-Goals:**
- Refactoring `systemPanel.js` (its interval-driven polling does not match the markdown-entry shape).
- Changing load semantics (no parallelization).
- Changing panel rendering, selection, or navigation.

## Decisions

**Decision 1: Hook location — `src/tui/hooks.js`.**
The project already has a shared hooks module (`createPanelState`). Adding `useMarkdownEntries` there keeps TUI hooks in one place. Alternative considered: a new `src/tui/useMarkdownEntries.js` file. Rejected to avoid fragmenting the hooks module; `hooks.js` is the established home for shared TUI state hooks.

**Decision 2: Hook contract — `useMarkdownEntries(dir, transform)` → `{ entries, loading }`.**
The hook owns the generic loader mechanics; the `transform` callback owns panel-specific filtering and entry shaping. This keeps the extraction DRY while preserving per-panel behavior. The hook does not sort — sorting remains a panel concern (memoryPanel sorts by timestamp).

**Decision 3: `transform` is async and per-file.**
Signature `(filepath, file, dir) => entry`. If it throws or returns `null`, the file is skipped. This preserves the existing per-file `try/catch` skip behavior. Alternative considered: a synchronous filter + async transform split. Rejected as it adds complexity without benefit.

**Decision 4: `readdir` failure returns `{ entries: [], loading: false }` without throwing.**
Matches the existing panels' behavior of showing an empty list on a missing/unreadable directory.

**Decision 5: `systemPanel.js` is out of scope.**
Its `gatherSystemInfo` runs on an interval and produces a single info object, not a list of markdown entries. Forcing it into the hook would distort the hook's contract. Its interval logic is left intact.

## Risks / Trade-offs

- [Transform serializes file processing] → Matches existing behavior; no parallelization introduced to avoid changing load semantics.
- [Per-panel behavior drift after refactor] → Existing `sessionsPanel.test.js` and any memoryPanel tests must pass unchanged; new hook tests cover the contract.
- [Hook becomes a catch-all] → Contract is deliberately narrow (markdown entries only); `systemPanel.js` polling is explicitly excluded to avoid over-generalization.

## Migration Plan

No deployment or rollback concerns — this is an internal TUI refactor. The change ships via the normal PR flow.

## Open Questions

None.
