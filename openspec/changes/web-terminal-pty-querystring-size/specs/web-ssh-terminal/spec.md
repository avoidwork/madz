# web-ssh-terminal — Delta Spec

## MODIFIED Requirements

### Requirement: Local PTY relay
The system SHALL spawn the container shell as a local PTY and pipe bytes bidirectionally between the browser terminal and the shell. The PTY SHALL be spawned at the terminal dimensions given by the WebSocket upgrade querystring (`cols` and `rows` parameters), clamped to safe bounds (cols 20–512, rows 5–128), and SHALL default to 80 columns by 24 rows when the parameters are missing, non-numeric, or otherwise invalid.

#### Scenario: PTY session opens
- **WHEN** a WebSocket connection is established
- **THEN** the server spawns the container shell as a PTY and pipes terminal input to and output from it

#### Scenario: PTY session closes
- **WHEN** the WebSocket connection closes
- **THEN** the server tears down the PTY session

#### Scenario: Querystring dimensions applied
- **WHEN** a WebSocket upgrade arrives with `cols=120` and `rows=40` in the querystring
- **THEN** the PTY is spawned at 120 columns by 40 rows

#### Scenario: Missing querystring defaults
- **WHEN** a WebSocket upgrade arrives without `cols` or `rows` parameters
- **THEN** the PTY is spawned at the default 80 columns by 24 rows

#### Scenario: Invalid querystring values default
- **WHEN** a WebSocket upgrade arrives with non-numeric or non-finite `cols`/`rows` values (e.g. `cols=abc`, `rows=-5`)
- **THEN** the PTY is spawned at the default 80 columns by 24 rows

#### Scenario: Out-of-range values are clamped
- **WHEN** a WebSocket upgrade arrives with `cols` or `rows` above or below the safe bounds
- **THEN** the PTY is spawned at the clamped bound (cols 20–512, rows 5–128)

## ADDED Requirements

### Requirement: Client transmits terminal dimensions on connect
The browser client SHALL capture the terminal's fitted grid dimensions after the initial fit and append them as `cols` and `rows` querystring parameters on the WebSocket URL. An explicit page-level querystring SHALL take precedence over the fitted values. The client SHALL reuse the same dimensions when reconnecting after a dropped connection.

#### Scenario: Fitted dimensions sent on connect
- **WHEN** the browser client opens the WebSocket after the initial fit completes
- **THEN** the WebSocket URL includes `cols` and `rows` parameters matching the terminal's grid dimensions

#### Scenario: Page querystring takes precedence
- **WHEN** the page URL itself carries `cols` and/or `rows` querystring parameters
- **THEN** the client uses those values instead of the fitted dimensions

#### Scenario: Reconnect reuses dimensions
- **WHEN** the WebSocket connection closes and the client reconnects
- **THEN** the re-established connection uses the same `cols` and `rows` parameters as the original connection