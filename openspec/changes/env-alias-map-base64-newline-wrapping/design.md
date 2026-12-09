# Design

## Context

See proposal.md — Why. `readEnvAliasMap()` in `src/config/loader.js` reads
`MADZ_ENV_ALIAS_MAP`, validates it against `/^[A-Za-z0-9+/]*={0,2}$/`, then decodes
and validates the JSON. GNU `base64` wraps at 76 columns by default, so realistic
maps fail validation. The strict check exists because Node's base64 decoder is
lenient and silently ignores invalid characters; a round-trip character-class check
is required to reject malformed input loudly.

## Goals / Non-Goals

**Goals:**
- Accept whitespace-wrapped base64 (newlines from `base64` wrapping, trailing
  newlines from `$(...)` substitution) without weakening validation.
- Keep the strict alphabet check and all downstream validation unchanged.
- Align `docs/CONFIGURATION.md` with the fixed behavior.

**Non-Goals:**
- Changing the alias-map application logic, resolution order, or any other
  validation rule.
- Supporting base64url or other encodings.

## Decisions

1. **Strip whitespace before validating and decoding** —
   `const raw = (process.env[ENV_ALIAS_MAP_VAR] ?? "").replace(/\s+/g, "")`.
   Alternative considered: teaching the regex to allow `\n` between chunks.
   Rejected — it complicates the pattern, still needs a decode path that tolerates
   newlines, and stripping matches how operators actually pipe `base64` output.
   Stripping only removes characters outside the base64 alphabet, so the strict
   check afterward is unchanged in strength.
2. **Keep the strict character check and the round-trip comment** — the rationale
   (Node's decoder is lenient) is sound; only the input normalization changes.
3. **Whitespace-only input is "no map"** — after stripping, an empty string takes
   the existing empty-value path and returns `{}`, consistent with unset behavior.
4. **Docs use `base64 -w0` with a `| tr -d '\n'` portability note** — `-w0` is
   GNU-only; `tr -d '\n'` works on BSD too. The docs also state that whitespace is
   tolerated, so either form works.

## Risks / Trade-offs

- [Stripping could mask malformed input] → The strict alphabet check runs after
  stripping; only base64-alphabet content is validated, so invalid input still
  throws. Existing invalid-base64 test must pass unchanged.
- [Whitespace inside the base64 payload could hide a typo] → Whitespace is not
  part of the base64 alphabet; removing it cannot turn invalid content into valid
  content beyond the intended wrapping tolerance.