# Spec Delta

## ADDED Requirements

### Requirement: Network-egress instruction injected unconditionally

The `loadSystemPrompt` function in `src/memory/prompts.js` SHALL unconditionally inject a network-egress instruction into the orchestrator's system prompt, replacing the `<!-- NETWORK_EGRESS_INSTRUCTION -->` token. The instruction SHALL state that the `restrictedProcess` tool denies network by default and that commands calling `gh` or any network service must be executed with `network: true` passed.

#### Scenario: Token replaced with network-egress instruction

- **WHEN** `loadSystemPrompt` loads a `SYSTEM_PROMPT.md` containing the `<!-- NETWORK_EGRESS_INSTRUCTION -->` token
- **THEN** the returned prompt contains the network-egress instruction text and does not contain the token

#### Scenario: Token stripped when injection disabled

- **WHEN** the network-egress injection is disabled
- **THEN** the returned prompt does not contain the `<!-- NETWORK_EGRESS_INSTRUCTION -->` token
