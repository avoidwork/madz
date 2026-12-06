# Proposal

## Why

The tool layer has two competing taxonomies. 43 of 44 tool directories are named by product domain, while `src/tools/fileExtract/` is named by operation and holds four tools that each belong to a domain of their own. Seven domains additionally split their capabilities across two or three tool names by accident of history rather than design, so a reader looking for "everything about PPTX" has to know to check two places. The correct shape already exists in the codebase — `code` and `image` both dispatch on an `action` enum — and this change finishes the pattern they started.

## What Changes

- **BREAKING** Retire 7 registered tool names: `generatePptx`, `generatePdf`, `createSkill`, `textToSpeech`, `transcribeAudio`, `searchSession`, `reflectionSessions`, `searchWeb`, `browser`, `namecom`. Registered tools go from 48 to 41.
- Merge `pptx` into one tool dispatching `read` | `create`.
- Merge `pdf` into one tool dispatching `read` plus its existing seven actions.
- Merge `skills` into one `skill` tool dispatching `load` | `create`.
- Merge `audio` into one tool dispatching `transcribe` | `speak`.
- Merge `session` into one tool dispatching `search` | `reflection`.
- Merge `web` into one tool dispatching `search` | `browse`.
- Rename `namecom` to `dns`, dispatching `lookup`.
- Dissolve `src/tools/fileExtract/`, `src/tools/tts/`, `src/tools/reflection/`, `src/tools/browser/`.
- Move shared helpers `zipExtractor.js` and `formatValidator.js` into `src/tools/common.js`.
- **BREAKING** Remove the `pptx` `templatePath` field, `loadTemplate()`, and `validateTemplatePath()`. The code path has never worked: pptxgenjs 4.0.1 has no `load()` method.
- Gate privileged actions at runtime using the `image` precedent — register on the lowest permission, reject the privileged action when its permission is absent.

## Capabilities

### New Capabilities

- `tool-action-dispatch`: The contract by which a domain tool exposes multiple capabilities through a single `action` enum — dispatch, unknown-action rejection, and per-action permission gating.

### Modified Capabilities

- `pptx-extraction`: The PPTX read capability becomes the `read` action of the merged `pptx` tool.
- `pdf-extraction`: The PDF read capability becomes the `read` action of the merged `pdf` tool.
- `docx-extraction`: The DOCX capability moves to `src/tools/docx/` as its own domain tool.
- `xlsx-extraction`: The XLSX capability moves to `src/tools/xlsx/` as its own domain tool.
- `file-extraction`: The shared ZIP/XML helpers move to `src/tools/common.js`; the `fileExtract` directory dissolves.
- `skill-tool`: Gains a `create` action; `createSkill` is retired as a registered name.
- `tts-tool`: Becomes the `speak` action of the merged `audio` tool.
- `audio-transcription`: Becomes the `transcribe` action of the merged `audio` tool.
- `session-search-tool`: Becomes the `search` action of the merged `session` tool.
- `web-search-tool`: Becomes the `search` action of the merged `web` tool.
- `web-search-config`: The search engine selector moves with the `web` tool's `search` action.
- `namecom-api`: Becomes the `lookup` action of the renamed `dns` tool.
- `config-driven-tool-outputs`: Names `generatePdf` and `generatePptx`, both retired.
- `browser-automation`: Becomes the `browse` action of the merged `web` tool.

## Impact

- **Code**: `src/tools/index.js` (imports at lines 16 and 23; `TOOL_PERMISSIONS` line 55; `TOOL_CLASSIFICATIONS` line 111; `TOOLS` line 365). Seven tool directories restructured; four dissolved; two created.
- **Agent surface**: Subagent tool lists derive from `TOOL_CLASSIFICATIONS` via `getToolsForAgentTypes()` and are rendered into each subagent's description (`src/agent/deepAgents.js:88,119`). A stale classification silently changes what the orchestrator sees (AGENTS.md 7.2).
- **Tests**: 12 test files relocate out of `tests/unit/fileExtract/` and `tests/unit/tools/fileExtract/`, both deleted. Four test files assert on tool names and must be updated.
- **Docs**: `docs/FEATURES.md`, `docs/FLOWS.md`, `docs/DEVELOPMENT.md`.
- **Skills**: `.skills/reflection/SKILL.md` lines 14 and 16 name the `reflectionSessions` tool.
- **Dependencies**: None added. `pptxgenjs`, `adm-zip`, `xml2js`, `pdf-parse`, `pdf-lib`, and `puppeteer` are already declared.

## Non-goals

- Implementing PPTX master-slide support via `defineSlideMaster()`. The `templatePath` field is removed, not replaced; master support is a new feature for its own change.
- Pruning dead exports in `formatValidator.js`. `getInternalPaths()`, `isZipFormat()`, and `usesXmlExtraction()` have zero callers in `src/` and were already dead before this change.
- Changing the behavior of any existing action. This is a surface reorganization, not a behavior change.
- Renaming the `pptx`, `pdf`, `skill`, `session`, or `web` tool names beyond the merges listed above.