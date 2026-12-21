# Design

## Context

See proposal.md - Why. The `restrictedProcess` tool's `executeForeground` and `executeBackground` paths in `src/tools/restrictedProcess/index.js` have four error-handling defects. The foreground path already attaches an `error` listener and handles the exit event; the background path does not. The shared exit handler collapses a null exit code to 0, and the timeout path never records that a timeout occurred.

## Goals / Non-Goals

**Goals:**
- Make background spawn failures return `{ ok: false, error }` instead of crashing the host.
- Report signal deaths with a non-zero exit and the signal name.
- Distinguish timeouts from normal runs via a `timedOut` flag.
- Return `{ ok: false, error }` from background when no pid is available.

**Non-Goals:**
- No change to the sandbox primitives (bwrap, prlimit, Landlock, seccomp).
- No change to the tool's Zod schema or public interface.
- No change to the `process` tool.

## Decisions

**Decision 1: Attach the error listener in `executeBackground` before `unref()`.**
The `error` event is emitted asynchronously after `spawn`. Attaching the listener synchronously right after `spawn` guarantees it is registered before any error can be emitted. On error, return `{ ok: false, error: err.message }`. Alternative considered: wrapping the whole body in try/catch — insufficient, because the `error` event is emitted asynchronously on the event loop, not thrown synchronously.

**Decision 2: Use `code ?? 0` and surface the `signal` field.**
Node's `exit` event passes `code = null` when the process dies by signal. `code ?? 0` preserves a genuine 0 exit while leaving a null code as null, so the result can report the signal. The `signal` argument is captured and included on the result. Alternative considered: `code || 0` — this is the bug; it maps null to 0.

**Decision 3: Set a `timedOut: true` flag in the timeout handler.**
The timeout `setTimeout` callback already guards with the `settled` flag. When it fires, set a `timedOut` flag that the `close` handler includes on the result. Alternative considered: returning a separate timeout result — rejected because the process group kill is asynchronous and the `close` handler is the single settle point.

**Decision 4: Return `{ ok: false, error }` when `child.pid` is undefined.**
`child.pid` is undefined on synchronous spawn failure. The error listener (Decision 1) captures the message. If the pid is undefined, return `{ ok: false, error }` rather than `ok: true` with an undefined pid.

## Risks / Trade-offs

- [The `error` event may fire after `unref()`] → Attach the listener synchronously before `unref()`; the listener is registered on the same tick as spawn.
- [A signal death with a null code could be mistaken for a normal exit] → Report the `signal` field explicitly; the result carries both `exitCode` and `signal`.
- [The timeout flag could be set after the process already closed] → Guard with the existing `settled` flag; the `close` handler is the single settle point.
