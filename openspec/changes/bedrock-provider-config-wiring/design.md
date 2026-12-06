# Design

## Context

See proposal.md — Why. The constraints that shape the approach:

- `ProvidersSchema` (`src/config/schemas/providers.js:149`) is `z.object({}).passthrough()`. `buildReverseMap()` (`src/config/loader.js:156`) walks `schema._def.shape`, so an empty shape yields zero entries — verified: 212 total reverse-map entries, none under `providers`.
- `DROPPED_KEYS` (`src/config/loader.js:18`) already filters `providers` and `credentials` out of env-var names, so `providers.bedrock.model` maps to `BEDROCK_MODEL` with no loader change.
- `BedrockProviderConfigSchema` declares `region: z.string().min(1)` with no default. js-yaml parses a bare `key:` as `null`, which fails both `z.string().min(1)` and `z.literal(...)`.
- `createBedrockChatModel` (`src/provider/bedrock.js:52`) reads region from `BEDROCK_AWS_REGION` / `AWS_REGION` and ignores `config.region`; it builds a native `ChatBedrockConverse`.
- `createChatModel` (`src/provider/openai.js:145-147`) already dispatches `type === "bedrock"` to that factory.

## Goals / Non-Goals

**Goals:**

- Make the Bedrock provider reachable from `config.yaml` and from environment variables.
- Resolve the BAG-vs-native tension by making the stub able to address BAG, rather than documenting a mismatch.
- Keep the existing native Converse path as the default so no existing test regresses.

**Non-Goals:**

- No change to `DROPPED_KEYS`, `applyDotPath`, `syncEnv`, or the loader's prefix allowlist.
- No credential fields in config for any provider.
- No change to region resolution precedence.

## Decisions

### 1. Shape `ProvidersSchema` rather than special-case the reverse map

`ProvidersSchema` becomes a `z.object({ azure, bedrock, copilot, fal, openai })` with each member `.default({})`, still `.passthrough()` at the top level. `buildReverseMap()` then walks the shape and emits `PROVIDERS.*` entries for free.

*Alternative considered:* teach `buildReverseMap()` a hand-rolled provider branch. Rejected — it would duplicate the path-derivation logic the loader already owns, and the loader is schema-driven by design.

*Alternative considered:* a `z.record(ProviderSchema)` with a discriminated union value. Rejected — the union's `type` literals would collide across members and the record marker path adds indirection the reverse map does not need for a fixed provider set.

`.passthrough()` is retained so a user's own `config.yaml` with an unenumerated provider key still validates.

### 2. `base_url` optional on the Bedrock schema, native path as fallback

`base_url: z.string().url().optional()` is added to `BedrockProviderConfigSchema`. `createBedrockChatModel` branches on it: set → OpenAI-compatible client pointed at the URL; unset → the existing `ChatBedrockConverse`, unchanged.

*Alternative considered:* a separate `type: "bedrock-gateway"` provider. Rejected — it would duplicate the schema, the dispatch branch, and the docs for what is one knob.

*Alternative considered:* documentation only, no code change. Rejected by the user: a stub pointing at the gateway that the code never reads is the mismatch the issue asks to resolve, not paper over.

The region guard runs before the branch, so both paths require `BEDROCK_AWS_REGION` / `AWS_REGION` and both throw the same clear error.

### 3. The stub carries real values, not empty placeholders

The `bedrock:` block in `config.yaml` carries a concrete `model`, `region`, and `base_url` rather than bare `key:` placeholders. A bare key parses as `null` and fails validation; an empty quoted string fails `min(1)` and `z.string().url()`. Real values also make the disabled stub self-documenting.

*Alternative considered:* a `z.preprocess` that strips `null` / `""` before validation. Rejected — it would silently mask genuinely malformed user config across every provider, and the schema's `min(1)` contract exists precisely to catch that.

### 4. Scheme allowlist on `base_url`

`base_url` is constrained to `https` / `http`. AGENTS.md §1.2 requires outbound tool URLs be validated against an allowlist and disallow `file://`, `gopher://`, `dict://`.

### 5. No credentials in config

The stub adds no `credentials` block. AWS credentials resolve from `AWS_BEARER_TOKEN_BEDROCK`, the `BEDROCK_AWS_ACCESS_KEY_ID` / `BEDROCK_AWS_SECRET_ACCESS_KEY` pair, or the default AWS credential chain — unchanged.

## Risks / Trade-offs

- **Shaped `ProvidersSchema` rejects a malformed provider block that `passthrough()` previously accepted.** → Mitigated by keeping `.passthrough()` at the top level (unknown *keys* still pass) and by testing that an unenumerated provider key validates.
- **The BAG branch touches tested provider code.** → Mitigated by making the branch additive: the native path is the `base_url`-unset default, and the existing native-path tests are untouched. New tests cover both branches.
- **`base_url` on a Bedrock config could point at a non-AWS host.** → Mitigated by the scheme allowlist and by documenting that the value is the user's own BAG deployment; no user-controlled URL is introduced that the harness did not already accept for the `openai` provider.
- **`region` in the stub is still decorative at runtime.** → Documented explicitly in the config block comment and in `docs/`, rather than left implicit. The schema keeps `min(1)` so a configured Bedrock provider still names a region.

## Migration Plan

Additive and backward compatible. A user with no `bedrock:` block sees the new stub disabled and the active provider unchanged (`openai`). Rollback is a revert of the commit; no data migration, no config file rewrite.