# Spec Delta

## Purpose

Makes the browser-based web relay installable as a desktop application through the browser's PWA install flow, by serving a web app manifest, an icon set, and a service worker that caches only static assets.

## ADDED Requirements

### Requirement: Web app manifest is served
The system SHALL serve a web app manifest at `/manifest.webmanifest` containing `name`, `short_name`, `start_url`, `display: "standalone"`, theme and background colors, and icon entries for 192px, 512px, and a maskable 512px icon, and the terminal frontend HTML SHALL link the manifest.

#### Scenario: Manifest requested
- **WHEN** a client requests `/manifest.webmanifest`
- **THEN** the server responds with 200 and a JSON body containing `name`, `short_name`, `start_url`, `display`, and `icons`

#### Scenario: Frontend links the manifest
- **WHEN** a client requests the web server root
- **THEN** the served HTML contains a `<link rel="manifest">` tag pointing at `/manifest.webmanifest`

### Requirement: Installable icon set is served
The system SHALL serve PNG icons at 192×192, 512×512, and a maskable 512×512 variant from the static asset directory, and the manifest SHALL reference all three with correct `sizes` and `purpose` values.

#### Scenario: Icons requested
- **WHEN** a client requests any icon path referenced by the manifest
- **THEN** the server responds with 200 and a valid PNG image of the declared dimensions

### Requirement: Service worker caches only static assets
The system SHALL serve a service worker script at `/sw.js` that caches only the static-asset allowlist (vendor assets, the shell HTML, the manifest, and icons) using a cache-first strategy, and SHALL NOT cache or intercept the WebSocket endpoint, any non-GET request, or any path outside the allowlist.

#### Scenario: Service worker requested
- **WHEN** a client requests `/sw.js`
- **THEN** the server responds with 200 and a JavaScript body

#### Scenario: Static asset cached
- **WHEN** the service worker handles a GET request for a path in the static-asset allowlist
- **THEN** it serves the response from cache when present, otherwise fetches from the network and stores it in the cache

#### Scenario: Session traffic never cached
- **WHEN** the service worker handles a request for `/ws` or any non-GET request
- **THEN** it passes the request to the network without caching or intercepting it

#### Scenario: Stale caches cleaned up
- **WHEN** the service worker activates after an update
- **THEN** it deletes caches from previous versions

### Requirement: Service worker registration is guarded
The browser client SHALL register the service worker only when the Service Worker API is available and the page is a secure context, and SHALL leave the relay fully functional when registration is skipped or fails.

#### Scenario: Registration on a secure context
- **WHEN** the page loads in a browser with Service Worker support on a secure context
- **THEN** the client registers `/sw.js`

#### Scenario: Registration skipped on insecure origin
- **WHEN** the page loads on a non-secure, non-localhost origin
- **THEN** the client does not register the service worker and the terminal operates normally

### Requirement: Install prompt is surfaced gracefully
The browser client SHALL defer the `beforeinstallprompt` event and expose an install affordance that triggers the browser's install prompt, and SHALL behave identically to the current relay when the event never fires.

#### Scenario: Install event fires
- **WHEN** the browser fires `beforeinstallprompt`
- **THEN** the client defers the event and shows an install affordance that, when activated, invokes the browser's install prompt

#### Scenario: Install event never fires
- **WHEN** the browser never fires `beforeinstallprompt`
- **THEN** the relay operates exactly as it does without PWA support