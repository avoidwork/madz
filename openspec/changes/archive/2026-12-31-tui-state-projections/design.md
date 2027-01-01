# Design: TUI State Projections

## Context

See proposal.md — Why. The TUI has an established panel system (`src/tui/panels.js`) with full-screen panel views. Each panel follows the `activeView`/`onViewChange` pattern. The stream consumer in `src/tui/conversationArea.js` processes events including `values` mode events that carry the full agent state. The existing `sanitize.js` module provides `sanitizeForTerminal()` for stripping control characters.

## Goals / Non-Goals

**Design Goals:**
- Minimal surface area: two new modules, minimal changes to existing files.
- Follow established patterns: panel component structure, registry pattern, sanitization.
- Zero new dependencies.

**Non-Goals:**
- No sidebar layout (full-panel view only).
- No dynamic code loading from config.
- No modification to the state schema or stream protocol.

## Decisions

### D1: Two-module split (panel + registry)

**Decision:** Separate the UI component (`stateProjectionPanel.js`) from the registry logic (`stateProjections.js`).

**Rationale:** Follows the separation seen in `subagentsPanel.js` (UI) + `subagentStore.js` (data). The registry is testable in isolation without React/Ink rendering. The panel component is a pure consumer of the registry.

**Alternative considered:** Single file. Rejected because it couples testable registry logic to React rendering, making unit tests harder.

### D2: Default renderer with safe JSON serialization

**Decision:** Implement a custom `safeStringify` with cycle detection rather than using a library.

**Rationale:** The state objects are simple (arrays, primitives, nested objects). A 20-line cycle-detecting serializer avoids adding a dependency. The existing codebase has no JSON serialization library.

**Alternative considered:** `json-stringify-safe` package. Rejected — unnecessary dependency for a simple use case.

### D3: Debounced state updates via useRef timer

**Decision:** Use a `useRef`-based debounce timer (33ms) in the panel component, matching the existing `debouncedContextUpdate` pattern in `conversationArea.js`.

**Rationale:** Consistent with existing code. 33ms matches the frame budget for smooth terminal rendering without excessive re-renders.

### D4: Deny list as a Set for O(1) lookup

**Decision:** Store the deny list as a `Set` internally, initialized from the default list merged with config.

**Rationale:** State objects can have many keys; O(1) lookup per key during serialization is preferable to array scanning.

### D5: Panel list + detail two-column layout on wide terminals

**Decision:** On terminals wider than 80 columns, show the projection list on the left and the detail view on the right (similar to `memoryPanel.js`'s `shouldUseSplitLayout`).

**Rationale:** Matches the established wide-terminal pattern. On narrow terminals, stack vertically with the list above the detail.

## Risks / Trade-offs

- **[Risk] Large state objects cause slow rendering** → Mitigation: 10KB truncation limit on the default renderer; built-in renderers show only summary fields.
- **[Risk] Rapid state updates cause flickering** → Mitigation: 33ms debounce on re-renders.
- **[Risk] Circular references crash JSON.stringify** → Mitigation: Custom safe serializer with a `WeakSet` seen-tracker.
- **[Trade-off] No custom renderers from config** → Users get JSON output for custom keys. Acceptable because arbitrary code execution from config is a security risk.

## Migration Plan

No migration needed. This is purely additive — new panel type, new modules. Existing panels are unaffected. Rollback is a simple revert of the feature branch.