# web-ssh-terminal — Delta Spec

## Removed Requirements

### Requirement: No resize control frame is sent or processed
The resize-frame prohibition added by the #2737 removal is removed: resize control frames are once again sent by the client and applied by the relay, as specified by the new "Resize control frame is sent and applied to the PTY" requirement below.

## Added Requirements

### Requirement: Resize control frame is sent and applied to the PTY
The system SHALL send a JSON resize control frame (`{"type":"resize","cols":N,"rows":N}`) over the WebSocket whenever the terminal grid changes, including the transition from the initial fit to the connected state. The relay SHALL intercept resize control frames before piping to the shell, clamp the dimensions to safe PTY bounds, and apply them via the PTY resize call. The relay SHALL NOT write a resize control frame to the shell as raw input.

#### Scenario: Client sends resize frame on connect
- **WHEN** the WebSocket connection opens
- **THEN** the client sends a resize control frame with the currently fitted grid

#### Scenario: Client sends resize frame on grid change
- **WHEN** the terminal grid changes after connect
- **THEN** the client sends a resize control frame with the new grid

#### Scenario: Relay applies a resize frame to the PTY
- **WHEN** a resize control frame arrives on the WebSocket
- **THEN** the relay clamps the dimensions and resizes the PTY without writing the frame to the shell

#### Scenario: Relay ignores a no-op resize
- **WHEN** a resize control frame arrives with dimensions equal to the PTY's current dimensions
- **THEN** the relay does not call the PTY resize and does not write the frame to the shell

#### Scenario: Malformed resize frame falls through
- **WHEN** a message that looks like a resize frame but has invalid dimensions arrives
- **THEN** the relay clamps to safe bounds and resizes the PTY, never writing the frame to the shell

## Modified Requirements

### Requirement: Terminal refits on window resize
The system SHALL refit the terminal to fill the browser window whenever the window is resized, in addition to the initial fit on load. The client SHALL propagate the fitted grid to the PTY so the shell and Ink TUI render at the browser's actual dimensions.

#### Scenario: Window resized
- **WHEN** the user resizes the browser window
- **THEN** the terminal refits to fill the new viewport dimensions

#### Scenario: Window maximized or restored
- **WHEN** the user maximizes or restores the browser window
- **THEN** the terminal refits to fill the resulting viewport dimensions

#### Scenario: Rapid window resizing
- **WHEN** the user resizes the window rapidly
- **THEN** the terminal refits without excessive intermediate refits

#### Scenario: PTY matches the fitted grid on connect
- **WHEN** the WebSocket connection opens after the initial fit
- **THEN** the client sends a resize control frame carrying the fitted grid and the relay resizes the PTY to it