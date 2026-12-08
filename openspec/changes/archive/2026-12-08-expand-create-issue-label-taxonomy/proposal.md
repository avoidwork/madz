# Proposal

## Why

The create-issue skill only permits two GitHub labels (`bug` and `feature`), forcing every issue into one of two buckets. This misclassifies work — e.g. issue 2306 (make apiKey optional for the default openai provider) is a small behavioral adjustment that is neither a bug nor a feature, but had to be filed as `bug`. Accurate labels matter for triage, filtering, and the scan-issues/fix-issue pipelines.

## What Changes

- Expand the create-issue skill's label allowlist from two labels (`bug`, `feature`) to five (`bug`, `feature`, `chore`, `docs`, `test`).
- Update the skill's categorization step to choose among all five types via the decision tool, keeping default-to-`feature` when uncertain.
- Update the skill's Gotchas section to match the new allowlist.
- Verify downstream pipelines (scan-issues, fix-issue) are unaffected by the expanded taxonomy.

## Capabilities

### New Capabilities

- `issue-label-taxonomy`: The fixed set of valid GitHub issue category labels the create-issue skill may apply, and the categorization rules that map issue descriptions to them.

### Modified Capabilities

(none)

## Impact

- `.skills/create-issue/SKILL.md` — label allowlist, categorization step, and Gotchas updated.
- `.skills/fix-issue/SKILL.md` — review only; its categorization priority order already lists the five types.
- `.skills/scan-issues/SKILL.md` — no change; filters on `approved` + `in progress` only.
- No application source code, tests, or config changes. The five labels already exist on the GitHub repo — no provisioning needed.

## Non-goals

- No GitHub label provisioning (labels already exist).
- No changes to scan-issues or fix-issue pipeline behavior beyond verification.
- No arbitrary/dynamic label support — the allowlist stays fixed and small.