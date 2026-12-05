# mcp-oauth-device-flow Specification

## Purpose

Provides an opt-in OAuth 2.0 Device Authorization Grant (RFC 8628) flow for MCP servers, so a user can complete authorization on a separate device and the provider can exchange the device code for tokens through the SDK's flow.

## Requirements

### Requirement: Device flow discovers authorization server metadata

The system SHALL, when the MCP OAuth2 auth provider is configured with `flow: "device"`, discover authorization server metadata from the MCP server URL in `prepareTokenRequest` to obtain the `device_authorization_endpoint` and `token_endpoint`, using RFC 9728 protected-resource metadata then RFC 8414 authorization-server metadata.

#### Scenario: Metadata discovered from the MCP server URL
- **WHEN** `prepareTokenRequest` is invoked with `flow: "device"` and a server URL that advertises a `device_authorization_endpoint`
- **THEN** the system discovers the device authorization endpoint and token endpoint from the server's metadata

### Requirement: Device flow fails loudly when no device endpoint is advertised

The system SHALL fail loudly with a clear, actionable error when device flow is requested but no `device_authorization_endpoint` is advertised, and SHALL NOT silently fall back to `authorization_code`.

#### Scenario: No device endpoint advertised
- **WHEN** `prepareTokenRequest` is invoked with `flow: "device"` and the discovered metadata does not advertise a `device_authorization_endpoint`
- **THEN** the system throws a clear error indicating the server does not advertise device authorization

### Requirement: Device flow requests a device code

The system SHALL request a device code from the discovered `device_authorization_endpoint` using the existing device-code primitive.

#### Scenario: Device code requested
- **WHEN** the device flow discovers a `device_authorization_endpoint`
- **THEN** the system requests a device code from that endpoint

### Requirement: Device flow surfaces verification URI and user code

The system SHALL surface the `verification_uri` and `user_code` to the user via a registered callback, defaulting to a clarify prompt or console print when no callback is set.

#### Scenario: Verification URI surfaced to the user
- **WHEN** a device code is obtained
- **THEN** the system surfaces the `verification_uri` and `user_code` to the user

### Requirement: Device flow polls until approved, denied, or expired

The system SHALL poll the token endpoint until the device flow is approved, denied, or expired, using the existing device-flow polling primitive.

#### Scenario: Device flow polls for approval
- **WHEN** a device code is obtained and the user has not yet approved it
- **THEN** the system polls the token endpoint until approval, denial, or expiry

### Requirement: Device flow returns device-code token request parameters

The system SHALL return `URLSearchParams` with `grant_type=urn:ietf:params:oauth:grant-type:device_code` and `device_code` from `prepareTokenRequest` for the device flow.

#### Scenario: Device-code token request returned
- **WHEN** the device flow completes polling and obtains a device code
- **THEN** `prepareTokenRequest` returns `URLSearchParams` with `grant_type=urn:ietf:params:oauth:grant-type:device_code` and `device_code`

### Requirement: Device flow selects the authorization server advertising the device endpoint

The system SHALL, when RFC 9728 protected-resource metadata advertises multiple `authorization_servers`, select the authorization server that advertises the `device_authorization_endpoint` rather than naively picking the first one.

#### Scenario: Multiple authorization servers advertised
- **WHEN** the discovered metadata advertises multiple `authorization_servers`
- **THEN** the system selects the authorization server that advertises the `device_authorization_endpoint`

### Requirement: Device flow is opt-in

The system SHALL keep the existing browser/PKCE and non-interactive behavior as the default, and SHALL enable the device flow only when `flow: "device"` is configured.

#### Scenario: Device flow is opt-in
- **WHEN** the auth provider is configured without `flow: "device"`
- **THEN** the device flow is not used and the existing default behavior applies
