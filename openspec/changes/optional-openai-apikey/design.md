# Design

## Context

`createChatModel` (`src/provider/openai.js`, ~lines 87-104) throws when `config.credentials?.apiKey` is falsy for non-Copilot providers, unless RTE late injection is active. The OpenAI SDK v7 client constructor requires a non-empty apiKey to pass its credential check. The Copilot path already uses a placeholder (`"copilot"`) and the RTE path uses `"rte-late-injection"` — both established precedents. The zod schema (`src/config/schemas/providers.js`) already declares apiKey optional.

## Goals / Non-Goals

**Goals:**
- Allow the default openai provider to be constructed without an apiKey, for local hosts (vLLM, Ollama).
- Keep all existing credential paths (Copilot, Azure, Bedrock, RTE) unchanged.

**Non-Goals:**
- No config schema changes.
- No changes to other providers.
- No request-time validation changes.

## Decisions

1. **Placeholder value `"not-needed"`.** A non-secret, self-documenting constant that satisfies the SDK's credential check. Local endpoints ignore the Authorization header. Alternatives considered: reusing `"rte-late-injection"` (rejected — conflates two distinct modes); omitting apiKey entirely (rejected — the SDK constructor throws `Missing credentials`).
2. **Treat empty string as absent.** The existing check is `!apiKey`, which already covers both `undefined` and `""` — no additional logic needed.
3. **Trade-off accepted:** a misconfigured remote provider missing a required key now fails at request time with a 401 instead of at construction time. The error remains clear, and the alternative blocks legitimate local-host configurations.

## Risks / Trade-offs

- Silent 401s on misconfigured remote providers. Mitigation: the server's 401 response is explicit; construction-time throwing blocked valid configurations.
- Test at tests/unit/provider/openai.test.js:445 pins the old throw behavior and must be inverted.