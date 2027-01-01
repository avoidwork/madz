# Design

## Context

The TUI (`src/tui/`) is an Ink-based React terminal UI. Panels are hardcoded components (conversationPanel, memoryPanel, skillsPanel, statusBar). The `TuiSchema` in `src/config/schemas/tui.js` controls visibility toggles but not what state is rendered.

## Goals / Non-Goals

**Goals:**
- Config-driven projection registry
- Four built-in renderers (list, meter, json, text)
- Graceful degradation (unknown channel/renderer = warning, not crash)
- Read-only state access

**Non-Goals:**
- Replacing existing panels
- Custom renderer plugins
- State mutation from projections

## Decisions

1. **New module `src/tui/projections.js`.** Exports `ProjectionRegistry` class and `createProjectionRenderer()`. Rationale: keeps projection logic separate from the Ink components.

2. **Config on `TuiSchema`.** Add `projections: z.array(ProjectionSchema).default([])` where `ProjectionSchema = z.object({ channel: z.string().min(1), renderer: z.string().min(1), position: z.string().default("right") })`. Rationale: follows the existing TUI config pattern.

3. **Renderer registry is a simple Map.** Built-in renderers are registered at module load. Unknown renderers are skipped with a warning at registration time. Rationale: KISS.

4. **Projection reads state lazily.** The registry stores the projection config; the TUI calls `registry.render(channel, state)` at render time. This avoids stale closures and allows state to change between renders.

## Risks / Trade-offs

- **Rapid state changes** → The TUI's existing render throttling applies; projections don't add their own.
- **PII in rendered content** → The `json` renderer uses the existing redaction utility before serializing.