# Tasks

## 1. Update create-issue skill label taxonomy

- [ ] 1.1 Replace the CRITICAL LABEL RULE in `.skills/create-issue/SKILL.md` with the five-label allowlist (`bug`, `feature`, `chore`, `docs`, `test`)
- [ ] 1.2 Expand the categorization step's decision-tool question and criteria to the five types, keeping default-to-`feature` when uncertain
- [ ] 1.3 Update the "no third option" default rule and the Gotchas label-discipline entry to match the new allowlist
- [ ] 1.4 Grep `.skills/create-issue/SKILL.md` for stale two-label language and confirm none remains

## 2. Verify downstream pipelines

- [ ] 2.1 Confirm `.skills/scan-issues/SKILL.md` filters on `approved` + `in progress` only and is unaffected
- [ ] 2.2 Confirm `.skills/fix-issue/SKILL.md` step 6 categorization recognizes all five types in its priority order

## 3. Verify labels and validation

- [ ] 3.1 Confirm the five labels exist on the GitHub repo via `gh label list`
- [ ] 3.2 Run `openspec validate` on the change and confirm it passes