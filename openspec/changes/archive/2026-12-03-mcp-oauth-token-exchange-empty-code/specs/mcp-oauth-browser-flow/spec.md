# Spec Delta

## MODIFIED Requirements

### Requirement: Authorization code exchange

The system SHALL exchange the captured authorization code for tokens using the PKCE code verifier and the callback redirect URI. The captured code SHALL be stored on the provider instance so the token exchange can read it directly, and the token request preparation SHALL return `undefined` when no code is available so the SDK falls back to the `authorizationCode` passed to the SDK `auth` rather than sending an empty `code`.

#### Scenario: Code exchanged for tokens

- **WHEN** the callback server captures a valid authorization code
- **THEN** the system exchanges that code for tokens using the PKCE code verifier and the callback redirect URI

#### Scenario: No code available falls back to passed code

- **WHEN** no authorization code is available on the provider instance or in the response store
- **THEN** the token request preparation returns `undefined` and the SDK uses the `authorizationCode` passed to `auth`
