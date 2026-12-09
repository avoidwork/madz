# token-estimation — Spec Delta

## REMOVED Requirements

### Requirement: Encoder resolution never passes an encoding name to encoding_for_model
**Reason:** The capability is obsolete. `calculateConversationTokens` in `src/tui/contextTokens.js` no longer exists and `tiktoken` is no longer a project dependency. Token estimation is performed by the model provider via `model.getNumTokensFromMessages()` in `src/provider/tokenBudgetMiddleware.js`.
**Migration:** Token budgeting behavior is specified in the `provider-token-budget` capability.

### Requirement: Model-derived encoder resolution
**Reason:** Tied to the removed tiktoken-based estimation path.
**Migration:** See `provider-token-budget`.

### Requirement: Char/4 fallback is last resort only
**Reason:** Tied to the removed tiktoken-based estimation path; the provider now derives estimates from the model itself.
**Migration:** See `provider-token-budget`.