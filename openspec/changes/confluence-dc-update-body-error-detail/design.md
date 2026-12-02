## Context

`buildRequest` in `src/tools/confluence/index.js` builds the `dc` update body without `id` or `type`, unlike the `dc` create branch. The failure path returns only `status`, `error` and `action`, dropping `result.body`.

## Goals / Non-Goals

**Goals:** a valid `dc` update body; diagnosable failures.
**Non-Goals:** changes to version handling, the Cloud branch, or `makeApiRequest`.

## Decisions

- Initialise the `dc` update body as `{ id: String(input.id), type: "page" }` before adding title/body/version.
- In the failure path, `JSON.parse(result.body)` inside try/catch; use `message` only when it is a non-empty string. Other shapes leave `error` unchanged.
- Return `body: result.body` on failure.

## Risks / Trade-offs

- [Untrusted server body] → parse defensively, extract only `message`, never echo headers or credentials.
- [Root cause inferred, not confirmed against a server] → the surfaced message will confirm or refute it.
