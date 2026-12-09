# Proposal

## Why

The `api.allowlist` schema comment in `src/config/schemas/api.js` claims "Empty = any public
host (internal addresses are always blocked)", but no such SSRF protection exists —
`src/sandbox/urlFilter.js` explicitly makes no assumptions about network topology and has no
built-in IP or hostname lists. A false claim of SSRF protection is worse than none, because
operators size their defences around it.

## What Changes

- Correct the JSDoc comment on the `allowlist` field of `ApiSchema` in
  `src/config/schemas/api.js` to match actual behaviour: an empty allowlist means any host
  reachable from the sandbox, and internal addresses are NOT blocked by default.
- Verify `docs/GLOSSARY.md` (filterUrl section) and `docs/THREAT_MODEL.md` already agree with
  the shipped behaviour (they do — no change expected).

## Non-goals

- Adding SSRF blocking (private-range / link-local filtering) to `filterUrl`. The issue
  explicitly defers that to a separate feature.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. This is a comment-only documentation fix; no spec-level behaviour changes. The change
sets `skip_specs: true` in its `.openspec.yaml`.

## Impact

- `src/config/schemas/api.js` — comment text only; zero behavioural impact.
- `docs/GLOSSARY.md`, `docs/THREAT_MODEL.md` — verification only; expected unchanged.
