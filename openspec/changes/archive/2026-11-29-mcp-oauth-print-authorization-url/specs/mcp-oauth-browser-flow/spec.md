# Spec Delta

## MODIFIED Requirements

### Requirement: Authorization URL surfaced via interrupt bridge
The system SHALL surface the authorization URL to the user through a clarification interrupt so the agent pauses until the browser flow completes.

**Updated behavior:** The system SHALL print the authorization URL directly to the user so they can visit it in their browser, without pausing the agent graph or requiring a checkpointer.

#### Scenario: Authorization URL presented
- **WHEN** the provider initiates the browser flow
- **THEN** the authorization URL is printed directly to the user

#### Scenario: Flow does not pause the agent graph
- **WHEN** the provider initiates the browser flow
- **THEN** the agent graph is not paused and no checkpointer is required

## REMOVED Requirements

### Requirement: Silent poller resumes the graph
**Reason**: The graph no longer pauses at a clarification interrupt, so the background poller that watched the response store and resumed the paused agent is dead code and is removed.
**Migration**: The authorization URL is printed directly to the user; the flow continues without pausing the graph, so no poller or resume-on-callback logic is needed.
