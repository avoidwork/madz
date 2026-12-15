# Spec Delta: provider-token-budget

## MODIFIED Requirements

### Requirement: Middleware is a no-op when the budget is disabled

When `maxTokensMinute` is `0`, the middleware SHALL pass through to `handler(request)` without reserving,
reconciling, releasing, or delaying — but SHALL still handle context-window errors and 429 retries.

#### Scenario: disabled middleware does not touch the budget
- **WHEN** `maxTokensMinute` is `0` and a dispatch occurs
- **THEN** `reserve` is not called and `current()` remains `0`

#### Scenario: disabled middleware still compacts on context-window error
- **WHEN** `maxTokensMinute` is `0` and a 400 context-window error occurs
- **THEN** `onContextWindowExceeded` is invoked and the request is re-sent once

#### Scenario: disabled middleware still retries 429
- **WHEN** `maxTokensMinute` is `0` and a 429 error occurs
- **THEN** the request is retried once after the delay