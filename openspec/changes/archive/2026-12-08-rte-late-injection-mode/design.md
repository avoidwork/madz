# Design

## Context

See proposal.md - Why. The harness currently enforces credential presence at multiple layers: the OpenAI provider throws when `credentials.apiKey` is absent (`src/provider/openai.js:87-93`), the `api` tool's `resolveCredential` fails on unset env vars (`src/tools/api/index.js:164-190`), and zod schemas reject configs that omit credentials (`src/config/schemas/api.js:22-34`). This design introduces an opt-in flag that relaxes all three layers so a runtime environment (RTE) can inject auth on the wire.

## Goals / Non-Goals

**Goals:**
- Add a single opt-in boolean flag `RTE_LATE_INJECTION` / `rteLateInjection`, defaulting to `false`.
- Relax provider credential requirements, bypass `api` tool credential resolution, and gate schema-level credential enforcement when the flag is set.
- Keep the flag available at schema-parse time and at runtime via the resolved config.

**Non-Goals:**
- No new secret storage or credential handling.
- No new provider type (`auth: none`).
- No unconditional relaxation of credential requirements.
- No change to URL allowlist, SSRF checks, or other non-credential validation.

## Decisions

### Decision 1: Runtime guard at call sites, not schema mutation
The flag gates behavior at the enforcement call sites (the OpenAI provider throw, `api` tool credential resolution) rather than mutating the zod schema objects in place. The schemas are read at parse time; gating the *validation* in the schema's `superRefine` is done by reading the flag from the resolved config. This keeps the schema definitions declarative and avoids fragile runtime mutation of frozen schema objects.

**Alternatives considered:**
- *Schema mutation at runtime* — rejected: mutating zod schemas after parse is fragile and hard to reason about.
- *A separate `auth: none` provider type* — rejected as too broad; touches every provider schema and the factory.

### Decision 2: Placeholder credential mirrors the Copilot pattern
When the flag is set and `credentials.apiKey` is absent, the OpenAI provider configures a placeholder (`opts.apiKey = "copilot"`-style) so the SDK sends the request and the RTE decorates the `Authorization` header at the transport layer. This reuses the existing Copilot placeholder pattern rather than introducing a new mechanism.

### Decision 3: Flag read from resolved config, available at parse and runtime
The flag is declared as a top-level `rteLateInjection: z.boolean().default(false)` in `ConfigSchema` (`src/config/config.js`). This makes `RTE_LATE_INJECTION` resolvable from the env var via the existing resolver in `src/config/loader.js` (which already parses `true`/`false` to booleans via `src/config/parse.js`), and recognized by `KNOWN_SECTIONS` so `syncEnv` does not skip it. The flag is read from `settings` at the enforcement call sites.

## Risks / Trade-offs

- [Enabling the flag shifts auth responsibility to the RTE] → The harness still enforces its URL allowlist and SSRF checks; only credential validation is relaxed. Document that enabling this mode means the harness no longer authenticates requests itself.
- [A config omitting credentials could pass validation when the flag is set] → This is the intended behavior; the flag is opt-in and defaults to `false`, preserving the default security posture.
- [The flag must be available at schema-parse time] → Declaring it in `ConfigSchema` ensures it is present in the resolved config before any schema validation runs.
