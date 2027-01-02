# Design

## Context

See proposal.md — Why. The constraints that shape the approach:

- `src/tools/index.js` holds three parallel maps keyed by tool name: `TOOL_PERMISSIONS` (line 55), `TOOL_CLASSIFICATIONS` (line 111), `TOOLS` (line 365). Every merge touches all three plus the imports at lines 16 and 23.
- Subagent tool lists are derived from `TOOL_CLASSIFICATIONS` via `getToolsForAgentTypes()` and rendered into each subagent's `description` (`src/agent/deepAgents.js:88,119`). AGENTS.md 7.2 requires that description to stay accurate — a stale classification silently changes what the orchestrator sees.
- `buildToolConfig()` gates registration per tool name in a `switch` (line 490). A merged tool with mixed permission requirements cannot be expressed by that switch alone.
- Two tools already demonstrate the target shape: `code` dispatches `search` | `index` with unregistered internal impls (`src/tools/code/code.js:19-20`), and `image` dispatches five actions with a runtime permission gate (`src/tools/image/index.js:361-376`, gated at `src/tools/index.js:535-554`).

## Goals / Non-Goals

**Goals:**

- One registered tool per product domain, dispatching on an `action` enum.
- No permission gate weakened by a merge.
- No retired tool name reachable by any caller, subagent, or skill.

**Non-Goals:**

- Changing the behavior of any existing action.
- Pruning dead exports in `formatValidator.js` (already dead before this change).
- Implementing PPTX master-slide support.

## Decisions

### 1. Follow the `image` pattern for mixed-permission merges

Register the merged tool on its **lowest** permission requirement, inject the higher permission flag into `runtimeOptions`, and reject the privileged action at runtime when absent.

*Alternative considered:* widen registration to the union. Rejected — it would make a read-only session unable to register `pptx` at all, losing the `read` action that previously worked. The `image` tool already solves this exact problem for `generate`.

Applied to: `pptx` (gate `create` on `filesystem:write`), `skill` (gate `create` on `filesystem:write`), `audio` (gate `speak` on `openaiApiKey`). Not applied to `pdf`, `session`, `web`, `dns` — their unions are already satisfied by one permission set.

### 2. Take the union of classifications, let the gate enforce

Where two merged tools had different classification lists, the merged tool takes the union. The permission gate does the enforcing, not the classification list.

*Alternative considered:* keep the narrower classification. Rejected — it would silently drop a subagent's access to an action it already had.

The one case worth naming: `session` goes from `search, research` (`searchSession`) plus `orchestrator` (`reflectionSessions`) to all three. This is not a widening of the reflection workflow — `reflectionSessions` is already in `ORCHESTRATOR_TOOLS` (line 354), so the classification list governs *subagent* routing only, and the reflection workflow stays bound to orchestrator through the skill's `metadata.agent: "orchestrator"` (`.skills/reflection/SKILL.md:6`).

### 3. Internal impls are not registered tools

Each merged tool's capabilities live in separate modules within the domain directory (`read.js`, `create.js`, `search.js`, `browse.js`, etc.) that export impl functions, not `tool()` instances. Only the domain's `index.js` exports a registered tool.

*Alternative considered:* keep the old `tool()` instances and wrap them. Rejected — it would preserve two registration paths and leave the retired names discoverable.

This is exactly how `code` is structured: `searchCode.js` and `indexCode.js` export `searchCodeImpl` / `indexCodeImpl`, and only `code.js` registers.

### 4. Shared helpers go to `src/tools/common.js`, not `src/shared/`

`zipExtractor.js` and `formatValidator.js` are consumed across domains (`formatValidator` by all four extract tools; `zipExtractor` by `docx`, `pptx`, `xlsx`). `src/tools/common.js` is the established home for tool-layer helpers of this scope, already imported by ten tool directories. `src/shared/` holds cross-app utilities (`logger.js`, `clarifyPrompt.js`, `cancelledToolMessage.js`) and is not used.

*Alternative considered:* `src/shared/`. Rejected — wrong scope; those are app-wide, not tool-layer.

### 5. Remove the broken PPTX template path rather than fix it

`src/tools/pptx/index.js:479` calls `pptx.load(templatePath)`. pptxgenjs 4.0.1 has no `load()` method — verified by invoking `createPptx` with a valid `templatePath`, which throws `TypeError: pptx.load is not a function`. The library's actual mechanism is `defineSlideMaster()` plus `masterSlideName`, a programmatic master definition, not a file load.

`templatePath`, `loadTemplate()`, `validateTemplatePath()`, and their tests are deleted.

*Alternative considered:* implement master-slide support. Rejected — it is a new feature, and folding it into a reorganization would make the change unreviewable. *Alternative considered:* leave the field. Rejected — it would carry a lie in the schema into the merged tool.

### 6. `formatValidator.js` moves unchanged

`getInternalPaths()`, `isZipFormat()`, and `usesXmlExtraction()` have zero callers in `src/` — referenced only by `tests/unit/fileExtract/formatValidator.test.js`. The sole production consumer is `validateFormat()`. The `pptx`/`odt`/`ods`/`odp`/`epub` entries in `INTERNAL_XML_PATHS` were already dead.

*Alternative considered:* prune them. Rejected — unrelated cleanup that would break a test file and expand the diff.

## Risks / Trade-offs

- **[Merging two tools weakens a permission gate]** → The runtime gate is the control. Each gated action gets a test asserting the structured error and the absence of side effects, not just the error message.
- **[Stale subagent tool list]** → `TOOL_CLASSIFICATIONS` is the single source for the description suffix. Update all three maps in the same commit as the merge, and assert in tests that no retired name appears in any subagent's tool list.
- **[Duplicate test files silently dropped]** → `zipExtractor.test.js` exists in both `tests/unit/fileExtract/` (1448 bytes) and `tests/unit/tools/fileExtract/` (3946 bytes) with different content. Both are preserved and merged; a naive dedupe would lose coverage.
- **[OpenSpec archive refuses a MODIFIED block that drops scenarios]** → Each delta copies every scenario from the current spec, then adds new ones. `openspec validate` is run before archive.
- **[Retired names linger in docs or skills]** → Grep for every retired name across `docs/`, `.skills/`, `skills/`, and `prompts/` after the code change. One skill names a retired tool: `.skills/reflection/SKILL.md` lines 14 and 16.

## Migration Plan

Single deployable change — no data migration, no config migration.

1. Land the code, registration, tests, and docs in one PR.
2. Rollback is a revert of that PR; nothing persists that would need cleaning up.
3. The OpenSpec archive syncs the delta specs into `openspec/specs/` as part of the same change.