# browser-automation — Spec Delta

## REMOVED Requirements

### Requirement: Browser tool drives a headless browser
**Reason:** The standalone `browser` tool and `src/tools/browser/browser.js` no longer exist. Browser actions were folded into the unified `web` tool (`src/tools/web/index.js`, `src/tools/web/browse.js`, `src/tools/web/browseHelpers.js`) by the change `collapse-tool-surface-per-domain`, which owns the unified tool surface spec.
**Migration:** See the `web-search-tool` and `config-driven-tool-outputs` capabilities under the `collapse-tool-surface-per-domain` change; browser actions are dispatched via the `web` tool's action parameter.

### Requirement: Browser tool supports navigation
**Reason:** Superseded by the unified `web` tool's browse actions.
**Migration:** See `collapse-tool-surface-per-domain` specs.

### Requirement: Browser tool supports clicking elements
**Reason:** Superseded by the unified `web` tool's browse actions.
**Migration:** See `collapse-tool-surface-per-domain` specs.

### Requirement: Browser tool supports typing and filling inputs
**Reason:** Superseded by the unified `web` tool's browse actions.
**Migration:** See `collapse-tool-surface-per-domain` specs.

### Requirement: Browser tool supports pressing keys
**Reason:** Superseded by the unified `web` tool's browse actions.
**Migration:** See `collapse-tool-surface-per-domain` specs.

### Requirement: Browser tool supports taking screenshots
**Reason:** Superseded by the unified `web` tool's browse actions.
**Migration:** See `collapse-tool-surface-per-domain` specs.

### Requirement: Browser tool supports extracting DOM text
**Reason:** Superseded by the unified `web` tool's browse actions.
**Migration:** See `collapse-tool-surface-per-domain` specs.

### Requirement: Browser tool supports waiting for conditions
**Reason:** Superseded by the unified `web` tool's browse actions.
**Migration:** See `collapse-tool-surface-per-domain` specs.

### Requirement: Browser tool supports evaluating JavaScript in page context
**Reason:** Superseded by the unified `web` tool's browse actions.
**Migration:** See `collapse-tool-surface-per-domain` specs.

### Requirement: Browser tool validates URLs against the sandbox allowlist
**Reason:** URL validation is enforced centrally by the sandbox URL filter (`src/sandbox/urlFilter.js`) for all outbound tool URLs, including the unified `web` tool.
**Migration:** See `sandbox-rte` and the URL allowlist requirements in the tool-layer specs.

### Requirement: Browser tool validates inputs with a Zod schema
**Reason:** Input validation now lives in the unified `web` tool's schema (`BrowserToolSchema`/`browseSchema` in `src/tools/web/browse.js`).
**Migration:** See `collapse-tool-surface-per-domain` specs.

### Requirement: Browser tool returns native structured objects
**Reason:** Superseded by the unified `web` tool's structured result contract.
**Migration:** See `config-driven-tool-outputs` under `collapse-tool-surface-per-domain`.

### Requirement: Browser tool connects to a remote browser via BROWSER_WS_ENDPOINT
**Reason:** Remote browser endpoint handling moved with the browse implementation into `src/tools/web/browse.js`/`browseHelpers.js`; the standalone tool spec no longer reflects the system.
**Migration:** See `collapse-tool-surface-per-domain` specs.

### Requirement: Browser tool validates the remote endpoint scheme
**Reason:** Tied to the removed standalone tool; endpoint scheme validation is part of the browse helpers.
**Migration:** See `collapse-tool-surface-per-domain` specs.

### Requirement: Browser tool reports remote connection failures clearly
**Reason:** Tied to the removed standalone tool.
**Migration:** See `collapse-tool-surface-per-domain` specs.

### Requirement: Browser tool keeps the remote endpoint secret
**Reason:** Tied to the removed standalone tool; secret handling for the endpoint is covered by the general secrets policy (AGENTS.md §1.2).
**Migration:** None required.