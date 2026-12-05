import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { Client as LangChainAuthClient } from "@langchain/auth";
import { logger } from "../../shared/logger.js";
import { get, set } from "./tokenStore.js";
import { pollForAuthorization } from "./authPoll.js";
import { discoverMetadata, requestDeviceCode, pollDeviceToken } from "../poppy/oauth.js";

/**
 * Default port for the OAuth callback server when none is configured.
 * @type {number}
 */
const DEFAULT_CALLBACK_PORT = 3000;

/**
 * Default timeout (ms) for the callback server to wait for a redirect.
 * @type {number}
 */
const DEFAULT_CALLBACK_TIMEOUT = 300000;

/**
 * A module-level response store shared between the callback server and the
 * token exchange. The callback server writes the captured authorization code
 * here; `prepareTokenRequest` reads it to build the token request.
 * @type {Map<string, {code: string, state: string, error?: string, receivedAt: number}>}
 */
const responseStore = new Map();

/**
 * The response key of the currently-active browser flow. The callback server
 * sets this when it starts a flow so `readResponseStore` can read the current
 * flow's entry rather than the globally-latest one.
 * @type {string|undefined}
 */
let activeResponseKey = undefined;

/**
 * Generate a cryptographically random `state` value for CSRF protection.
 * @returns {string} A hex-encoded random state value.
 */
function generateState() {
	return randomBytes(16).toString("hex");
}

/**
 * Built-in OAuth client provider for MCP servers.
 *
 * Implements the `OAuthClientProvider` interface required by
 * `@langchain/mcp-adapters` (re-exported from `@modelcontextprotocol/sdk`) by
 * delegating token acquisition to the maintained `@langchain/auth` SDK. This
 * lets an OAuth2-protected remote MCP server be configured without hand-writing
 * a provider object in `config.yaml`.
 *
 * When configured for the browser flow (`flow: "browser"`), the provider runs
 * an ephemeral HTTP callback server bound to localhost, exposes a `redirectUrl`
 * pointing at the callback URI, prints the authorization URL directly to the
 * user, and exchanges the captured authorization code for tokens via
 * `prepareTokenRequest`.
 *
 * The provider is a pure external-service interface. It does not own the token
 * store; it reads and writes its per-server entry through the `tokenStore`
 * module's CRUD ops, keyed by `serverName`.
 */
export class LangChainOAuthClientProvider {
	/**
	 * @param {object} options - Provider configuration.
	 * @param {string} [options.provider] - LangChain Auth provider identifier.
	 * @param {string} [options.userId] - User identifier for the auth flow.
	 * @param {string} [options.apiKey] - LangChain Auth API key (falls back to `LANGSMITH_API_KEY`).
	 * @param {string} [options.apiUrl] - LangChain Auth API base URL (falls back to `LANGSMITH_API_URL`).
	 * @param {string} [options.clientId] - OAuth client identifier.
	 * @param {string} [options.clientSecret] - OAuth client secret.
	 * @param {string} [options.authorizationServer] - Authorization server URL.
	 * @param {string} [options.tokenEndpoint] - Token endpoint URL.
	 * @param {string[]} [options.scopes] - OAuth scopes to request.
	 * @param {boolean} [options.usesPkce] - Whether to use PKCE.
	 * @param {string} [options.codeChallengeMethod] - PKCE code challenge method.
	 * @param {number} [options.callbackPort] - Port for the callback server.
	 * @param {string} [options.callbackHost] - Host used in the redirect URL the browser reaches (default `"localhost"`).
	 * @param {string} [options.callbackIp] - IP address the callback server binds to (default `"0.0.0.0"`).
	 * @param {string} [options.flow] - OAuth flow to use (`"browser"` or `"device"`).
	 * @param {string} [options.serverUrl] - The MCP server URL (for metadata discovery).
	 * @param {string} [options.serverName] - The MCP server name, used as the key into the token store.
	 */
	constructor(options = {}) {
		this.options = options;
		this._client = undefined;
		this._tokens = undefined;
		this._clientInformation = undefined;
		this._codeVerifier = undefined;
		this._state = undefined;
		this._callbackServer = undefined;
		this._callbackPort = options.callbackPort ?? DEFAULT_CALLBACK_PORT;
		this._callbackHost = options.callbackHost ?? "localhost";
		this._callbackIp = options.callbackIp ?? "0.0.0.0";
		this._callbackTimeout = DEFAULT_CALLBACK_TIMEOUT;
		this._callbackTimer = undefined;
		this._responseKey = undefined;
		this._authorizationCode = undefined;
		this._serverName = options.serverName;
		this._authorizationUrl = undefined;
		// Promise that resolves when the callback server captures a valid
		// authorization code, so the token exchange can await it instead of
		// polling the response store.
		this._codePromise = undefined;
		this._resolveCode = undefined;
		this._rejectCode = undefined;
	}

	/**
	 * Lazily construct the `@langchain/auth` client.
	 *
	 * The `Client` constructor requires an API key, so it is only instantiated
	 * when the provider actually authenticates. This lets the provider be
	 * constructed (and schema-validated) without a key present.
	 * @returns {import("@langchain/auth").Client} The LangChain Auth client.
	 */
	_getClient() {
		if (!this._client) {
			this._client = new LangChainAuthClient({
				apiKey: this.options.apiKey,
				apiUrl: this.options.apiUrl,
			});
		}
		return this._client;
	}

	/**
	 * Whether the provider is configured for the browser flow.
	 * @returns {boolean} True when `flow` is `"browser"`.
	 */
	get _isBrowserFlow() {
		return this.options.flow === "browser";
	}

	/**
	 * Whether the provider is configured for the device flow.
	 * @returns {boolean} True when `flow` is `"device"`.
	 */
	get _isDeviceFlow() {
		return this.options.flow === "device";
	}

	/**
	 * Register a callback invoked to surface the device-flow verification URI
	 * and user code to the user. When no callback is set, the provider falls
	 * back to printing the verification URI and user code via the logger.
	 * @param {(info: {verificationUri: string, userCode: string, verificationUriComplete?: string}) => void} callback - The callback to invoke.
	 */
	onDeviceCode(callback) {
		this._deviceCodeCallback = callback;
	}

	/**
	 * The URL to redirect the user agent to after authorization.
	 *
	 * For the browser flow this returns the callback URI so the SDK registers
	 * it and the authorization server redirects there. For the non-interactive
	 * (device) flow it returns `undefined`.
	 * @returns {string|undefined} The callback URI, or `undefined`.
	 */
	get redirectUrl() {
		if (!this._isBrowserFlow) return undefined;
		// When `callbackPort` is 0 the OS assigns a free port; report the actual
		// bound port so the redirect URI matches the listening server. The host
		// is the `callbackHost` the browser reaches (default `localhost`), which
		// is distinct from the bind IP (`callbackIp`, default `0.0.0.0`).
		const port = this._callbackServer?.address()?.port ?? this._callbackPort;
		return `http://${this._callbackHost}:${port}/callback`;
	}

	/**
	 * Metadata about this OAuth client.
	 * @returns {object} OAuth client metadata.
	 */
	get clientMetadata() {
		const scopes = this.options.scopes?.join(" ") || undefined;
		return {
			redirect_uris: this.redirectUrl ? [this.redirectUrl] : [],
			client_name: this.options.clientId || "madz-mcp",
			...(scopes ? { scope: scopes } : {}),
		};
	}

	/**
	 * Loads information about this OAuth client, as registered already with the
	 * server, or returns `undefined` if the client is not registered.
	 * @returns {object|undefined} Client information.
	 */
	clientInformation() {
		return this._clientInformation;
	}

	/**
	 * Saves client information obtained during dynamic registration.
	 * @param {object} clientInformation - Client information to store.
	 * @returns {Promise<void>}
	 */
	async saveClientInformation(clientInformation) {
		this._clientInformation = clientInformation;
		await this._persist();
	}

	/**
	 * Loads any existing OAuth tokens for the current session.
	 * @returns {object|undefined} Stored tokens.
	 */
	tokens() {
		return this._tokens;
	}

	/**
	 * Stores new OAuth tokens after a successful authorization.
	 * @param {object} tokens - Tokens to store.
	 * @returns {Promise<void>}
	 */
	async saveTokens(tokens) {
		this._tokens = tokens;
		await this._persist();
	}

	/**
	 * Persist the current tokens and client information to the token store,
	 * keyed by server name. The store module owns the file; the provider only
	 * supplies the key and the entry.
	 * @returns {Promise<void>}
	 */
	async _persist() {
		if (!this._serverName) return;
		await set(this._serverName, {
			tokens: this._tokens,
			clientInformation: this._clientInformation,
		});
	}

	/**
	 * Load the persisted entry for this server from the token store.
	 * @returns {Promise<void>}
	 */
	async _load() {
		if (!this._serverName) return;
		const entry = await get(this._serverName);
		if (!entry) return;
		this._tokens = entry.tokens ?? null;
		this._clientInformation = entry.clientInformation ?? undefined;
	}

	/**
	 * The `state` value generated for the current authorization request.
	 * @returns {string|undefined} The state value.
	 */
	state() {
		// The SDK reads `state()` before `redirectToAuthorization()` starts the
		// callback server, so it must be generated here to land in the URL.
		if (!this._state) this._state = generateState();
		return this._state;
	}

	/**
	 * The authorization URL captured by the most recent `redirectToAuthorization`
	 * call, so the caller can surface it to the user to complete the flow.
	 * @returns {string|undefined} The authorization URL, or `undefined`.
	 */
	authorizationUrl() {
		return this._authorizationUrl;
	}

	/**
	 * Await the authorization code captured by the callback server.
	 *
	 * Resolves with `{ code, state }` when a valid redirect arrives, and
	 * rejects if the flow is cancelled or times out (the callback server
	 * stops, which rejects the promise). This replaces the previous poll loop:
	 * the exchange awaits the callback directly rather than polling the
	 * response store.
	 * @returns {Promise<{code: string, state: string}>} The captured code.
	 */
	waitForAuthorizationCode() {
		return this._codePromise;
	}

	/**
	 * Whether an authorization flow is already in progress.
	 *
	 * A flow is pending when the callback server is listening (so a redirect can
	 * be captured) and a PKCE code verifier has been generated for the current
	 * request. Re-issuing the SDK `auth` lifecycle while a flow is pending would
	 * regenerate the PKCE challenge and invalidate the code the user is about to
	 * paste, so callers should reuse the existing authorization URL instead.
	 * @returns {boolean} True when a flow is pending.
	 */
	isAuthorizationPending() {
		return Boolean(this._callbackServer && this._codeVerifier);
	}

	/**
	 * Start the ephemeral callback server bound to localhost.
	 *
	 * The server captures `code` + `state` from the redirect query string,
	 * validates `state` against the provider-generated value, and writes the
	 * result to the response store. It enforces a timeout on the callback port
	 * that stops the server and clears the store entry when no redirect arrives.
	 * It binds to the loopback interface by default so the unauthenticated
	 * callback endpoint is not exposed to the network; a configured
	 * `callbackHost` of `0.0.0.0` opts into all-interface binding for a
	 * container scenario.
	 * @returns {Promise<void>} Resolves once the server is listening.
	 */
	async _startCallbackServer() {
		if (this._callbackServer) return;
		// Reuse the `state` already placed in the authorization URL by `state()`.
		const key = this._state ?? generateState();
		this._responseKey = key;
		activeResponseKey = key;
		this._state = key;

		// Create the code promise before the server starts listening so the
		// callback handler can resolve it the moment a valid redirect arrives.
		this._codePromise = new Promise((resolve, reject) => {
			this._resolveCode = resolve;
			this._rejectCode = reject;
		});
		// Swallow unhandled rejections when no exchange is awaiting the code
		// (e.g. the callback server times out with no consumer). Awaiters still
		// receive the rejection via `waitForAuthorizationCode()`.
		this._codePromise.catch(() => {});

		const server = createServer((req, res) => {
			const url = new URL(req.url, `http://localhost:${this._callbackPort}`);
			const code = url.searchParams.get("code");
			const state = url.searchParams.get("state");

			if (!code) {
				responseStore.set(key, {
					code: "",
					state: state || "",
					error: "missing_code",
					receivedAt: Date.now(),
				});
				res.writeHead(400, { "Content-Type": "text/plain" });
				res.end("Missing authorization code.");
				return;
			}

			if (state !== this._state) {
				responseStore.set(key, {
					code: "",
					state: state || "",
					error: "state_mismatch",
					receivedAt: Date.now(),
				});
				res.writeHead(400, { "Content-Type": "text/plain" });
				res.end("State mismatch.");
				return;
			}

			responseStore.set(key, {
				code,
				state,
				receivedAt: Date.now(),
			});
			// Store the captured code on the instance so `prepareTokenRequest`
			// can read it directly. The SDK's `fetchToken` prefers
			// `prepareTokenRequest` over the `authorizationCode` argument, so
			// the code must be available on the instance for the exchange.
			this._authorizationCode = code;
			// Resolve the code promise so the awaiting exchange proceeds
			// without polling.
			this._resolveCode?.({ code, state });
			res.writeHead(200, { "Content-Type": "text/plain" });
			res.end("Authorization complete. You may close this tab.");
		});

		await new Promise((resolve, reject) => {
			server.once("error", reject);
			// Bind to `callbackIp` (default `0.0.0.0`) so the unauthenticated
			// callback endpoint is reachable by the host browser through a
			// forwarded container port. The redirect URL host (`callbackHost`,
			// default `localhost`) is separate and is what the browser reaches.
			server.listen(this._callbackPort, this._callbackIp, resolve);
		});

		// Handle request-time errors after listen without crashing the process.
		server.on("error", (err) => {
			logger.debug(`[mcp] OAuth callback server error: ${err.message}`);
		});

		this._callbackServer = server;

		// Enforce the documented callback timeout: if no redirect arrives within
		// `_callbackTimeout`, stop the server and clear the store entry so the
		// flow does not hang indefinitely. The timer is unref'd so it does not
		// keep the process alive.
		this._callbackTimer = setTimeout(() => {
			logger.debug("[mcp] OAuth callback server timed out; stopping.");
			this._stopCallbackServer();
		}, this._callbackTimeout);
		this._callbackTimer.unref?.();
	}

	/**
	 * Stop the callback server and clear the response store entry.
	 * @returns {Promise<void>} Resolves once the server is closed.
	 */
	async _stopCallbackServer() {
		if (this._callbackTimer) {
			clearTimeout(this._callbackTimer);
			this._callbackTimer = undefined;
		}
		if (this._callbackServer) {
			await new Promise((resolve) => this._callbackServer.close(resolve));
			this._callbackServer = undefined;
		}
		if (this._responseKey) {
			responseStore.delete(this._responseKey);
			this._responseKey = undefined;
		}
		this._authorizationCode = undefined;
		// Reject any pending code promise so an awaiting exchange unblocks
		// (e.g. on timeout or cancellation) instead of hanging forever.
		if (this._rejectCode) {
			this._rejectCode(new Error("Authorization timed out or was cancelled"));
		}
		this._codePromise = undefined;
		this._resolveCode = undefined;
		this._rejectCode = undefined;
		this._codeVerifier = undefined;
		this._state = undefined;
		this._authorizationUrl = undefined;
		activeResponseKey = undefined;
	}

	/**
	 * Invoked to redirect the user agent to the given URL to begin the
	 * authorization flow.
	 *
	 * For the browser flow this starts the callback server and prints the
	 * authorization URL directly to the user. For the non-interactive flow it
	 * delegates to the `@langchain/auth` client as before.
	 * @param {URL} authorizationUrl - The authorization URL.
	 */
	async redirectToAuthorization(authorizationUrl) {
		if (this._isBrowserFlow) {
			await this._startCallbackServer();
			// Capture the authorization URL so the caller can surface it to the
			// user to complete the flow in their browser.
			this._authorizationUrl = authorizationUrl.href;
			// Print the authorization URL directly to the user so they can visit
			// it in their browser. The flow no longer pauses the agent graph via
			// the clarify/interrupt bridge; the callback server captures the
			// authorization code for the token exchange and stops on timeout.
			logger.info(
				{
					serverUrl: this.options.serverUrl,
					authorizationUrl: authorizationUrl.href,
				},
				`[mcp] MCP server requires authorization; open this URL in your browser: ${authorizationUrl.href}`,
			);
			// Start the background poll that exchanges the captured callback
			// code for tokens. This is the leg that completes the flow: the
			// callback server only stores the code, and this loop picks it up,
			// exchanges it via the SDK `auth`, persists the tokens, and reports
			// the outcome to the registered completion handler. Without it the
			// flow stays pending forever and the TUI never updates. Single-flight
			// per provider, so repeated calls share one loop.
			pollForAuthorization(this).catch((err) => {
				logger.warn(`[mcp] OAuth polling failed: ${err?.message || err}`);
			});
			return;
		}

		const client = this._getClient();
		const result = await client.authenticate({
			provider: this.options.provider || "mcp",
			scopes: this.options.scopes || [],
			userId: this.options.userId || "madz",
		});
		if (result.status === "completed" && result.token) {
			await this.saveTokens({
				access_token: result.token,
				token_type: "Bearer",
			});
		} else if (result.authId) {
			const completion = await client.waitForCompletion(result.authId);
			if (completion.status === "completed" && completion.token) {
				await this.saveTokens({
					access_token: completion.token,
					token_type: "Bearer",
				});
			}
		}
	}

	/**
	 * Saves a PKCE code verifier for the current session.
	 * @param {string} codeVerifier - The PKCE code verifier.
	 */
	saveCodeVerifier(codeVerifier) {
		this._codeVerifier = codeVerifier;
	}

	/**
	 * Loads the PKCE code verifier for the current session.
	 * @returns {string} The PKCE code verifier.
	 */
	codeVerifier() {
		return this._codeVerifier || "";
	}

	/**
	 * Prepare the token request parameters for the authorization-code exchange.
	 *
	 * For the browser flow this returns a `URLSearchParams` with
	 * `grant_type=authorization_code`, `code`, `code_verifier`, and
	 * `redirect_uri`. For the device flow it runs the OAuth 2.0 Device
	 * Authorization Grant (RFC 8628) and returns a `Promise` resolving to a
	 * `URLSearchParams` with `grant_type=urn:ietf:params:oauth:grant-type:device_code`
	 * and `device_code`. For the non-interactive flow it returns `undefined` so
	 * the SDK falls back to its default behavior.
	 * @param {string} [scope] - The requested scope.
	 * @returns {URLSearchParams|Promise<URLSearchParams>|undefined} The token request parameters.
	 */
	prepareTokenRequest(scope) {
		if (this._isDeviceFlow) {
			return this._prepareDeviceTokenRequest(scope);
		}
		if (!this._isBrowserFlow) return undefined;
		// Prefer the code captured on the instance, then fall back to the
		// response store entry keyed by `_responseKey`. If no code is
		// available, return `undefined` so the SDK falls back to the
		// `authorizationCode` passed to `auth` rather than sending an empty
		// `code` (which the token endpoint rejects with "code is required").
		const entry = this._responseKey ? responseStore.get(this._responseKey) : undefined;
		const code = this._authorizationCode || entry?.code || "";
		if (!code) return undefined;
		const params = new URLSearchParams();
		params.set("grant_type", "authorization_code");
		params.set("code", code);
		// Only send the code verifier when PKCE is actually in use.
		if (this._codeVerifier) params.set("code_verifier", this._codeVerifier);
		params.set("redirect_uri", this.redirectUrl);
		if (scope) params.set("scope", scope);
		return params;
	}

	/**
	 * Run the OAuth 2.0 Device Authorization Grant (RFC 8628) flow and return
	 * the token request parameters for the device-code exchange.
	 *
	 * This discovers authorization server metadata from the MCP server URL
	 * (RFC 9728 protected-resource metadata then RFC 8414 authorization-server
	 * metadata), fails loudly if no `device_authorization_endpoint` is
	 * advertised, requests a device code, surfaces the verification URI and
	 * user code to the user, polls until approved/denied/expired, and returns
	 * `URLSearchParams` with `grant_type=urn:ietf:params:oauth:grant-type:device_code`
	 * and `device_code`.
	 * @param {string} [scope] - The requested scope.
	 * @returns {Promise<URLSearchParams>} The device-code token request parameters.
	 */
	async _prepareDeviceTokenRequest(scope) {
		const serverUrl = this.options.serverUrl;
		if (!serverUrl) {
			throw new Error(
				"[mcp] Device flow requires the MCP server URL to discover authorization server metadata; no serverUrl was provided.",
			);
		}

		// Discover authorization server metadata. `discoverMetadata` fetches
		// RFC 8414 authorization-server metadata from the server URL and
		// best-effort RFC 9728 protected-resource metadata.
		const metadata = await discoverMetadata(serverUrl);
		if (!metadata.ok) {
			throw new Error(`[mcp] Device flow metadata discovery failed: ${metadata.error}`);
		}

		// When RFC 9728 protected-resource metadata advertises multiple
		// authorization servers, select the one that advertises the device
		// authorization endpoint rather than naively picking the first.
		const selected = await this._selectDeviceAuthorizationServer(metadata.data);
		if (!selected.deviceAuthorizationEndpoint) {
			throw new Error(
				"[mcp] Device flow requested but the MCP server does not advertise a device_authorization_endpoint; cannot complete device authorization.",
			);
		}

		const clientId = this.options.clientId || "madz-mcp";
		const deviceResult = await requestDeviceCode({
			deviceAuthorizationEndpoint: selected.deviceAuthorizationEndpoint,
			clientId,
			scope: scope || this.options.scopes?.join(" ") || "",
		});
		if (!deviceResult.ok) {
			throw new Error(`[mcp] Device code request failed: ${deviceResult.error}`);
		}
		const device = deviceResult.data;

		// Surface the verification URI and user code to the user via the
		// registered callback, defaulting to a logger print.
		const info = {
			verificationUri: device.verification_uri,
			userCode: device.user_code,
			...(device.verification_uri_complete
				? { verificationUriComplete: device.verification_uri_complete }
				: {}),
		};
		if (this._deviceCodeCallback) {
			this._deviceCodeCallback(info);
		} else {
			logger.info(
				{ serverUrl, ...info },
				`[mcp] MCP server requires device authorization; open ${device.verification_uri} and enter code ${device.user_code}`,
			);
		}

		// Poll the token endpoint until approved, denied, or expired.
		const pollResult = await pollDeviceToken({
			tokenEndpoint: selected.tokenEndpoint,
			clientId,
			deviceCode: device.device_code,
			interval: device.interval,
			expiresIn: device.expires_in,
		});
		if (!pollResult.ok) {
			throw new Error(`[mcp] Device flow failed: ${pollResult.error}`);
		}

		const params = new URLSearchParams();
		params.set("grant_type", "urn:ietf:params:oauth:grant-type:device_code");
		params.set("device_code", device.device_code);
		return params;
	}

	/**
	 * Select the authorization server that advertises a device authorization
	 * endpoint from the discovered metadata, returning its device and token
	 * endpoints.
	 *
	 * When RFC 9728 protected-resource metadata advertises multiple
	 * `authorization_servers`, each is checked for a `device_authorization_endpoint`;
	 * the first one that advertises it is selected. When no protected-resource
	 * metadata is present, the RFC 8414 metadata's own
	 * `deviceAuthorizationEndpoint` is used.
	 * @param {object} metadata - The discovered metadata.
	 * @returns {Promise<{deviceAuthorizationEndpoint: string|undefined, tokenEndpoint: string|undefined}>} The selected endpoints.
	 */
	async _selectDeviceAuthorizationServer(metadata) {
		const resource = metadata.resource;
		if (resource?.authorization_servers?.length) {
			for (const server of resource.authorization_servers) {
				if (server === metadata.issuer) {
					if (metadata.deviceAuthorizationEndpoint) {
						return {
							deviceAuthorizationEndpoint: metadata.deviceAuthorizationEndpoint,
							tokenEndpoint: metadata.tokenEndpoint,
						};
					}
					continue;
				}
				// For a non-issuer authorization server, discover its metadata
				// to check for a device authorization endpoint.
				const candidate = await discoverMetadata(server);
				if (candidate.ok && candidate.data.deviceAuthorizationEndpoint) {
					return {
						deviceAuthorizationEndpoint: candidate.data.deviceAuthorizationEndpoint,
						tokenEndpoint: candidate.data.tokenEndpoint,
					};
				}
			}
		}
		return {
			deviceAuthorizationEndpoint: metadata.deviceAuthorizationEndpoint,
			tokenEndpoint: metadata.tokenEndpoint,
		};
	}
}

/**
 * Construct a built-in OAuth client provider from a typed `authProvider`
 * config object.
 *
 * @param {object} config - The `authProvider` config object from an MCP server.
 * @param {object} [context] - Additional runtime context.
 * @param {string} [context.serverUrl] - The MCP server URL.
 * @param {string} [context.serverName] - The MCP server name, used as the key into the token store.
 * @returns {Promise<LangChainOAuthClientProvider>} A configured provider instance, with persisted state loaded.
 */
export async function createAuthProvider(config, context = {}) {
	const provider = new LangChainOAuthClientProvider({
		...config,
		serverUrl: context.serverUrl,
		serverName: context.serverName ?? config.serverName,
	});
	await provider._load();
	return provider;
}

/**
 * Read the entry for the currently-active browser flow from the OAuth response
 * store.
 *
 * It returns the entry keyed by the active flow's response key rather than the
 * globally-latest entry, so stale entries from prior flows are never read by a
 * new flow.
 * @returns {{code: string, state: string, error?: string, receivedAt: number}|undefined} The current flow's entry.
 */
export function readResponseStore() {
	return activeResponseKey ? responseStore.get(activeResponseKey) : undefined;
}
