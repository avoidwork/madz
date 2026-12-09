# Tasks

## 1. Correct the schema comment

- [ ] 1.1 Replace the `allowlist` JSDoc comment in `src/config/schemas/api.js` with:
  `/** Allowed hosts / URLs. Empty = any host reachable from the sandbox; internal addresses are NOT blocked by default. */`
  (verify: `grep -n "internal addresses" src/config/schemas/api.js` shows the corrected text and no "always blocked" claim)

## 2. Verify documentation consistency

- [ ] 2.1 Confirm `docs/GLOSSARY.md` (filterUrl section) and `docs/THREAT_MODEL.md` state that
  internal addresses are reachable / not blocked by default, matching the corrected comment
  (verify: grep both files; no edit expected)

## 3. Verification

- [ ] 3.1 Run `npm run test` and `npm run lint`; both must pass
  (verify: exit code 0 for each)

## Workflow follow-up

- Archive this change and push via commit-push (handled by the create-feature pipeline).
