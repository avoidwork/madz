# Spec Delta: acp-transport

## Purpose

Defines how the ACP (Agent Client Protocol) server exposes its JSON-RPC 2.0 interface over pluggable transports — stdio (default) and a woodland-based HTTP binding — including configuration, authentication, origin validation, and streaming notifications for containerized deployments.

## ADDED Requirements

### Requirement: Transport-agnostic JSON-RPC handling

The ACP server SHALL process JSON-RPC 2.0 messages through a transport-agnostic handler that validates the message, enforces the concurrency limit (`maxConcurrentRequests`), requires initialization before non-initialize methods, dispatches to the method handler, and applies the request timeout (`requestTimeoutMs`). The stdio transport SHALL remain the default and preserve its existing line-delimited behavior exactly.

#### Scenario: stdio remains the default
- **WHEN** no `acp.transport` is configured
- **THEN** the ACP server reads newline-delimited JSON-RPC from stdin and writes responses/notifications to stdout, behaving identically to the pre-change implementation

#### Scenario: concurrency limit enforced on any transport
- **WHEN** more than `maxConcurrentRequests` requests are in flight
- **THEN** further requests receive a JSON-RPC error response with the RATE_LIMITED error code

#### Scenario: request timeout enforced on any transport
- **WHEN** a dispatched request exceeds `requestTimeoutMs`
- **THEN** the client receives a JSON-RPC error response with the TIMEOUT error code

### Requirement: woodland HTTP transport

When `acp.transport` is `http`, the ACP server SHALL expose its JSON-RPC interface over HTTP built on woodland (the project's secure HTTP framework). Raw node:http servers SHALL NOT be used. The transport SHALL mount a single `POST /acp` endpoint accepting one JSON-RPC message per request, and SHALL rely on woodland's built-in body-size limiting, CORS/origin validation, and Host header handling rather than reimplementing them.

#### Scenario: JSON-RPC request over HTTP
- **WHEN** a client POSTs a valid JSON-RPC request to `/acp`
- **THEN** the server responds with the JSON-RPC response as the HTTP response body

#### Scenario: malformed JSON-RPC
- **WHEN** a client POSTs a body that is not valid JSON or not a valid JSON-RPC message
- **THEN** the server responds with HTTP 400 and a JSON-RPC error response (PARSE_ERROR or INVALID_REQUEST code)

#### Scenario: body size limit
- **WHEN** a client POSTs a body exceeding the configured woodland body limit
- **THEN** the request is rejected per woodland's body-size handling (HTTP 413)

### Requirement: streaming notifications over HTTP

While an HTTP request is being processed, the server SHALL deliver ACP notifications (agent progress, tool calls) to the client as they occur, using woodland SSE/chunked response support, in addition to the final JSON-RPC response.

#### Scenario: notifications stream during message processing
- **WHEN** a client POSTs an `acp/session/message` request and the agent emits stream chunks or tool-use events
- **THEN** the client receives the notifications as SSE events before the final JSON-RPC response completes

#### Scenario: SSE connection drop
- **WHEN** an HTTP client disconnects mid-stream
- **THEN** the server does not crash and does not leak listeners or timers for that connection

### Requirement: HTTP transport authentication

When `acp.transport` is `http`, the server SHALL authenticate requests using the Agent Protocol auth pattern (Bearer API key or HS256 JWT) wired through woodland middleware. The stdio transport SHALL NOT require authentication. Credentials SHALL come from configuration with environment-variable interpolation; they SHALL NOT be hardcoded or echoed in errors or logs.

#### Scenario: unauthorized request
- **WHEN** auth is configured and a client POSTs to `/acp` without a valid Bearer token
- **THEN** the server responds with HTTP 401 and no JSON-RPC dispatch occurs

#### Scenario: authorized request
- **WHEN** a client POSTs to `/acp` with a valid Bearer API key or JWT
- **THEN** the request is dispatched to the JSON-RPC handler

#### Scenario: stdio requires no auth
- **WHEN** `acp.transport` is `stdio`
- **THEN** no authentication is performed

### Requirement: ACP transport configuration

The ACP config schema SHALL provide `acp.transport` (enum `stdio` | `http`, default `stdio`), `acp.port` (integer in the valid TCP range, default 3900), `acp.host` (string, default `127.0.0.1`), and an optional `acp.allowedOrigins` list. Defaults SHALL keep existing configurations parsing and behaving identically. When `acp.transport` is `http`, the server SHALL bind on the configured host and port.

#### Scenario: defaults are backward compatible
- **WHEN** an existing ACP config without the new keys is parsed
- **THEN** `transport` is `stdio`, and behavior is unchanged

#### Scenario: invalid transport value
- **WHEN** `acp.transport` is set to a value other than `stdio` or `http`
- **THEN** config validation fails

#### Scenario: http bind
- **WHEN** `acp.transport` is `http` with `acp.port` 3900 and `acp.host` `127.0.0.1`
- **THEN** the woodland server listens on `127.0.0.1:3900` and the bound address is logged at startup

### Requirement: origin allowlist

The woodland HTTP transport SHALL be constructed with the configured `acp.allowedOrigins` as its origin allowlist, defaulting to an empty list (woodland's deny-all CORS default). woodland's built-in origin validation and Host header handling SHALL apply to the ACP endpoint.

#### Scenario: empty allowlist denies cross-origin
- **WHEN** `acp.allowedOrigins` is not configured and a browser sends a cross-origin request
- **THEN** woodland's deny-all CORS handling rejects the request

#### Scenario: configured allowlist permits listed origins
- **WHEN** a request originates from an origin listed in `acp.allowedOrigins`
- **THEN** woodland's CORS handling permits it