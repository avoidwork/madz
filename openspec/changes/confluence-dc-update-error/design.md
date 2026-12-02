# Design

## Context

See proposal.md - Why. The Confluence tool's `update` action fails with a bare `HTTP 400` in `dc` mode. The `dc` update branch in `src/tools/confluence/index.js` builds a PUT body that omits `type: "page"` and `id`, which Confluence DC REST v1 `PUT /rest/api/content/{id}` requires. The failure path also discards `result.body`, so the server's actual error message is lost.

## Goals / Non-Goals

**Goals:**
- Make the `dc` update request body conform to the Confluence DC REST v1 contract by including `id` (as a string) and `type: "page"`.
- Surface the server's error message on failure by parsing `result.body` defensively and returning `error` of the form `HTTP <status>: <message>` when a `message` field is present.
- Include the raw `body` in the failure result.

**Non-Goals:**
- No change to the `cloud` update path or to `create`/`get`.
- No change to `src/tools/api/index.js` (`makeApiRequest` already keeps `body` on the result).
- No change to authentication or configuration handling.

## Decisions

- **Initialize the `dc` update body with `id` and `type`:** `const body = { id: String(input.id), type: "page" };` then add title/body/version. This mirrors the `dc` create branch and satisfies the DC REST v1 contract. `id` is coerced to string to match the API's string id type.
- **Defensive error parsing:** In the `!result.ok` branch, attempt `JSON.parse(result.body)` inside a try/catch, verify the parsed value is an object with a string `message`, and if so return `error: "${result.error}: ${detail}"`. Otherwise fall back to the bare `result.error`. This treats server error bodies as untrusted data and never echoes credentials or headers.
- **Return raw body on failure:** Include `body: result.body` in the failure result alongside `status`, `error`, and `action`.

## Risks / Trade-offs

- [Server error bodies are untrusted] → Parse defensively with try/catch and a type check; extract only `message`.
- [Breaking the `cloud` path] → The change is scoped to the `dc` branch and the failure path; the `cloud` branch is untouched.

## Migration Plan

No migration required. This is a bug fix with no schema or API changes.

## Open Questions

None.
