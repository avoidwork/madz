# Tasks

## 1. Shared helpers and the pptx merge

- [x] 1.1 Move `zipExtractor.js` and `formatValidator.js` into `src/tools/common.js` unchanged, and verify `npm run test` passes with the existing `zipExtractor` and `formatValidator` suites still green against the new import paths
- [x] 1.2 Move `src/tools/fileExtract/pptx.js` to `src/tools/pptx/read.js` and `pptxParser.js` to `src/tools/pptx/pptxParser.js`, exporting impl functions rather than `tool()` instances, and verify the moved extract logic is reachable from the pptx module
- [x] 1.3 Delete `templatePath` from the pptx schema, `loadTemplate()`, `validateTemplatePath()`, and their tests, and verify no reference to any of the three remains in `src/` or `tests/`
- [x] 1.4 Add an `action` enum (`read` | `create`) to the pptx schema with a dispatcher in `src/tools/pptx/index.js`, keeping the tool name `pptx`, and verify unit tests cover both actions plus unknown-action rejection
- [x] 1.5 Gate the `create` action at runtime on `filesystem:write` following the `image` pattern, and verify a test asserts the structured error and that no file is written when the permission is absent
- [x] 1.6 Update `TOOL_PERMISSIONS`, `TOOL_CLASSIFICATIONS`, and `TOOLS` in `src/tools/index.js` to register `pptx` and retire `generatePptx`, and verify `buildToolConfig()` registers `pptx` and not `generatePptx`

## 2. The pdf merge

- [x] 2.1 Move `src/tools/fileExtract/pdf.js` to `src/tools/pdf/read.js` and `pdfParser.js` to `src/tools/pdf/pdfParser.js`, exporting impl functions, and verify the moved extract logic is reachable from the pdf module
- [x] 2.2 Add `read` to `PDF_ACTIONS` and dispatch it in `src/tools/pdf/index.js`, keeping the tool name `pdf` and retiring `generatePdf`, and verify unit tests cover all eight actions plus unknown-action rejection
- [x] 2.3 Verify the `read` action performs no filesystem writes, and verify a test asserts no output file is created
- [x] 2.4 Update `TOOL_PERMISSIONS`, `TOOL_CLASSIFICATIONS`, and `TOOLS` to register `pdf` and retire `generatePdf`, and verify `buildToolConfig()` registers `pdf` and not `generatePdf`

## 3. The docx and xlsx moves

- [x] 3.1 Create `src/tools/docx/` with `index.js` and `docxParser.js` moved from `fileExtract`, and verify the `docx` tool registers and its tests pass from the new path
- [x] 3.2 Create `src/tools/xlsx/` with `index.js`, `xlsxParser.js`, and `xlsxJson.js` moved from `fileExtract`, and verify the `xlsx` tool registers and its tests pass from the new path
- [x] 3.3 Delete `src/tools/fileExtract/` including its barrel, and verify the directory no longer exists and no import references the old path

## 4. The skills merge

- [x] 4.1 Split `src/tools/skills/index.js` into `load.js` and `create.js` exporting impl functions, and verify both impls are reachable from the skills module
- [x] 4.2 Add an `action` enum (`load` | `create`) with a dispatcher, keeping the tool name `skill` and retiring `createSkill`, and verify unit tests cover both actions plus unknown-action rejection
- [x] 4.3 Gate the `create` action at runtime on `filesystem:write`, and verify a test asserts the structured error and that no skill directory is created when the permission is absent
- [x] 4.4 Update `TOOL_PERMISSIONS`, `TOOL_CLASSIFICATIONS`, and `TOOLS` to register `skill` and retire `createSkill`, and verify `buildToolConfig()` registers `skill` and not `createSkill`

## 5. The audio merge

- [x] 5.1 Move `src/tools/tts/index.js` to `src/tools/audio/speak.js` and `src/tools/audio/index.js` to `src/tools/audio/transcribe.js`, exporting impl functions, and verify both impls are reachable from the audio module
- [x] 5.2 Add an `action` enum (`transcribe` | `speak`) with a dispatcher, registering one `audio` tool and retiring `transcribeAudio` and `textToSpeech`, and verify unit tests cover both actions plus unknown-action rejection
- [x] 5.3 Gate the `speak` action on the OpenAI key as `textToSpeech` does today, and verify a test asserts the structured error when no key is available
- [x] 5.4 Update `TOOL_PERMISSIONS`, `TOOL_CLASSIFICATIONS`, and `TOOLS` to register `audio` and retire both former names, and verify `buildToolConfig()` registers `audio` and not `textToSpeech` or `transcribeAudio`

## 6. The session merge

- [x] 6.1 Move `src/tools/session/index.js` to `src/tools/session/search.js` and `src/tools/reflection/index.js` to `src/tools/session/reflection.js`, exporting impl functions, and verify both impls are reachable from the session module
- [x] 6.2 Add an `action` enum (`search` | `reflection`) with a dispatcher, registering one `session` tool and retiring `searchSession` and `reflectionSessions`, and verify unit tests cover both actions plus unknown-action rejection
- [x] 6.3 Update `TOOL_PERMISSIONS`, `TOOL_CLASSIFICATIONS`, and `TOOLS` to register `session` with the union classification, and verify `buildToolConfig()` registers `session` and not either former name
- [x] 6.4 Update `.skills/reflection/SKILL.md` lines 14 and 16 to reference the `session` tool's `reflection` action, and verify no retired tool name remains in that file

## 7. The web and dns merges

- [x] 7.1 Move `src/tools/web/index.js` to `src/tools/web/search.js`, `src/tools/browser/browser.js` to `src/tools/web/browseHelpers.js`, and `src/tools/browser/index.js` to `src/tools/web/browse.js`, exporting impl functions, and verify both impls are reachable from the web module
- [x] 7.2 Add an `action` enum (`search` | `browse`) with a dispatcher, registering one `web` tool and retiring `searchWeb` and `browser`, and verify unit tests cover both actions plus unknown-action rejection
- [x] 7.3 Move `src/tools/dns/namecom.js` to `src/tools/dns/lookup.js` and rename the tool `namecom` to `dns` with a `lookup` action, and verify unit tests cover the action plus unknown-action rejection
- [x] 7.4 Update `TOOL_PERMISSIONS`, `TOOL_CLASSIFICATIONS`, and `TOOLS` for both merges, and verify `buildToolConfig()` registers `web` and `dns` and not `searchWeb`, `browser`, or `namecom`

## 8. Test relocation and registration coverage

- [ ] 8.1 Relocate the 12 test files out of `tests/unit/fileExtract/` and `tests/unit/tools/fileExtract/`, preserving both distinct `zipExtractor.test.js` files (1448 and 3946 bytes) rather than deduplicating, and verify every relocated suite still passes
- [ ] 8.2 Delete `tests/unit/fileExtract/` and `tests/unit/tools/fileExtract/` once empty, and verify neither directory exists
- [ ] 8.3 Update `tests/unit/tool_index.test.js`, `tests/unit/tool_registration.test.js`, `tests/unit/tools_orchestrator.test.js`, and `tests/unit/agentDefinitions.test.js` for the new tool names, and verify all four suites pass
- [ ] 8.4 Add a registration test asserting no retired tool name appears in `TOOL_PERMISSIONS`, `TOOL_CLASSIFICATIONS`, or `TOOLS`, and verify it fails when a retired name is reintroduced

## 9. Documentation

- [ ] 9.1 Update the tool table, permission gating table, and subagent tool lists in `docs/FEATURES.md` for the merged surface, and verify no retired tool name remains in that file
- [ ] 9.2 Update the permission flow and module map in `docs/FLOWS.md`, and verify no retired tool name or dissolved directory remains in that file
- [ ] 9.3 Update the directory map in `docs/DEVELOPMENT.md`, and verify the `pptx/` entry reflects the merged tool

## 10. Integration verification

- [ ] 10.1 Run `npm run lint`, `npm run test`, and `npm run coverage`, and verify all three pass with no reference to a retired tool name anywhere in `src/`, `tests/`, `docs/`, or `.skills/`

## Workflow follow-up

- Archive the OpenSpec change and sync the delta specs into `openspec/specs/` (handled by the create-feature pipeline after implementation).