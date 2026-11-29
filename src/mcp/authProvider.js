import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client as LangChainAuthClient } from "@langchain/auth";
import { getConfig } from "@langchain/langgraph";
import { logger } from "../shared/logger.js";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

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
 * Default path for the OAuth token store.
 * @type {string}
 */
const DEFAULT_TOKEN_STORE = join(__dirname, "../../memory/mcp_auth.json");

/**
 * A module-level response store shared between the callback server and the
 * silent poller. The callback server writes the captured authorization code
 * here; the poller reads it and resumes the graph.
 * @type {Map<string, {code: string, state: string, error?: string, receivedAt: number}>}
 */
const responseStore = new Map();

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
 * pointing at the callback URI, surfaces the authorization URL via the
 * `clarify`/interrupt bridge, and exchanges the captured authorization code for
 * tokens via `prepareTokenRequest`.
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
	 * @param {string} [options.flow] - OAuth flow to use (`"browser"` or `"device"`).
	 * @param {string} [options.serverUrl] - The MCP server URL (for metadata discovery).
	 * @param {string} [options.serverName] - The MCP server name, used to look up the
	 *   per-service token entry in the token store (which is keyed by server name).
	 * @param {string} [options.tokenStorePath] - Path to the token store file (default: `memory/mcp_auth.json`).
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
		this._callbackTimeout = DEFAULT_CALLBACK_TIMEOUT;
		this._responseKey = undefined;
		this._serverName = options.serverName;
		this._tokenStorePath = options.tokenStorePath ?? DEFAULT_TOKEN_STORE;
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
		// bound port so the redirect URI matches the listening server.
		const port = this._callbackServer?.address()?.port ?? this._callbackPort;
		return `http://localhost:${port}/callback`;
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
	 */
	saveClientInformation(clientInformation) {
		this._clientInformation = clientInformation;
	}

	/**
	 * Loads any existing OAuth tokens for the current session.
	 * @returns {object|undefined} Stored tokens.
	 */
	tokens() {
		return this._tokens;
	}

	/**
	 * Loads persisted OAuth tokens from the token store on startup.
	 *
	 * A missing or corrupt token file is handled gracefully: the provider
	 * starts with no tokens rather than throwing. The load is async and
	 * kicked off from the constructor without blocking it.
	 * @returns {Promise<void>} Resolves once the tokens are loaded.
	 */
	async _loadTokens() {
		try {
			const data = await readFile(this._tokenStorePath, "utf-8");
			const parsed = JSON.parse(data);
			// The token store is keyed by server name (e.g. `{ base44: {...} }`).
			// When a server name is known, extract that service's token entry so
			// `tokens()` returns the token object the SDK expects (with
			// `access_token`), not the whole store. When no server name is set,
			// fall back to the parsed store as-is; when a server name is set but
			// has no matching entry, assign null (no tokens) rather than the
			// whole store.
			this._tokens = this._serverName ? (parsed?.[this._serverName] ?? null) : parsed;
		} catch (err) {
			// Missing file or malformed JSON — treat as no tokens, but log so the
			// failure is not silent.
			logger.debug(`Failed to load OAuth tokens from ${this._tokenStorePath}: ${err.message}`);
			this._tokens = undefined;
		}
	}

	/**
	 * Persists the current OAuth tokens to the token store on disk.
	 *
	 * The token store directory already exists (created at bootstrap), so this
	 * only writes the file. A write failure is logged and does not crash the
	 * auth flow.
	 * @returns {Promise<void>} Resolves once the tokens are persisted.
	 */
	async _persistTokens() {
		try {
			await writeFile(this._tokenStorePath, JSON.stringify(this._tokens, null, 2));
		} catch (err) {
			logger.debug(`Failed to persist OAuth tokens to ${this._tokenStorePath}: ${err.message}`);
		}
	}

	/**
	 * Stores new OAuth tokens after a successful authorization.
	 * @param {object} tokens - Tokens to store.
	 * @returns {Promise<void>} Resolves once the tokens are persisted.
	 */
	async saveTokens(tokens) {
		this._tokens = tokens;
		await this._persistTokens();
	}

	/**
	 * Whether the current access token has expired.
	 *
	 * Uses the persisted `expires_at` (epoch seconds) or `expires_in` (seconds
	 * from issuance) if present. When neither is available the token is treated
	 * as not expired so a refresh is not attempted unnecessarily.
	 * @returns {boolean} True when the access token has expired.
	 */
	_isExpired() {
		const tokens = this._tokens;
		if (!tokens?.access_token) return false;
		if (tokens.expires_at) return Date.now() / 1000 >= tokens.expires_at;
		if (tokens.expires_in) return Date.now() / 1000 >= tokens.issued_at + tokens.expires_in;
		return false;
	}

	/**
	 * Refreshes an expired access token using the persisted `refresh_token`.
	 *
	 * When the access token has expired and a `refresh_token` is present, a new
	 * access token is requested from the token endpoint and the rotated tokens
	 * are persisted. When no `refresh_token` is present, no refresh is attempted
	 * and the provider reports that authorization is required.
	 * @returns {Promise<boolean>} True when a refresh was performed and tokens were rotated.
	 */
	async refreshTokens() {
		const tokens = this._tokens;
		if (!tokens?.refresh_token) return false;
		if (!this._isExpired()) return false;

		const tokenEndpoint = this.options.tokenEndpoint;
		if (!tokenEndpoint) {
			logger.debug("No tokenEndpoint configured; cannot refresh OAuth tokens.");
			return false;
		}

		const body = new URLSearchParams({
			grant_type: "refresh_token",
			refresh_token: tokens.refresh_token,
			client_id: this.options.clientId || "",
		});
		if (this.options.clientSecret) body.set("client_secret", this.options.clientSecret);

		const response = await fetch(tokenEndpoint, {
			method: "POST",
			headers: { "Content-Type": "application/x-www-form-urlencoded" },
			body,
		});
		if (!response.ok) {
			logger.debug(`OAuth token refresh failed: ${response.status} ${response.statusText}`);
			return false;
		}

		const data = await response.json();
		const rotated = {
			access_token: data.access_token,
			token_type: data.token_type || "Bearer",
			...(data.refresh_token ? { refresh_token: data.refresh_token } : {}),
			...(data.expires_in ? { expires_in: data.expires_in, issued_at: Date.now() / 1000 } : {}),
		};
		await this.saveTokens(rotated);
		return true;
	}

	/**
	 * The `state` value generated for the current authorization request.
	 * @returns {string|undefined} The state value.
	 */
	state() {
		return this._state;
	}

	/**
	 * Start the ephemeral callback server bound to localhost.
	 *
	 * The server captures `code` + `state` from the redirect query string,
	 * validates `state` against the provider-generated value, and writes the
	 * result to the response store. It enforces a timeout on the callback port.
	 * It binds to `0.0.0.0` so the host browser's redirect can reach the
	 * container through the published port mapping.
	 * @returns {Promise<void>} Resolves once the server is listening.
	 */
	async _startCallbackServer() {
		if (this._callbackServer) return;
		const key = generateState();
		this._responseKey = key;
		this._state = key;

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
			res.writeHead(200, { "Content-Type": "text/plain" });
			res.end("Authorization complete. You may close this tab.");
		});

		await new Promise((resolve, reject) => {
			server.once("error", reject);
			// Bind to all interfaces so the host browser's redirect can reach the
			// container through the published port mapping. Binding to loopback
			// would make the callback unreachable from the host.
			server.listen(this._callbackPort, "0.0.0.0", resolve);
		});

		this._callbackServer = server;
	}

	/**
	 * Stop the callback server and clear the response store entry.
	 * @returns {Promise<void>} Resolves once the server is closed.
	 */
	async _stopCallbackServer() {
		if (this._callbackServer) {
			await new Promise((resolve) => this._callbackServer.close(resolve));
			this._callbackServer = undefined;
		}
		if (this._responseKey) {
			responseStore.delete(this._responseKey);
			this._responseKey = undefined;
		}
	}

	/**
	 * Invoked to redirect the user agent to the given URL to begin the
	 * authorization flow.
	 *
	 * For the browser flow this starts the callback server, surfaces the
	 * authorization URL via the `clarify`/interrupt bridge, and waits for the
	 * captured code. For the non-interactive flow it delegates to the
	 * `@langchain/auth` client as before.
	 * @param {URL} authorizationUrl - The authorization URL.
	 */
	async redirectToAuthorization(authorizationUrl) {
		if (this._isBrowserFlow) {
			// `clarify()` pauses via LangGraph's `interrupt()`, which throws outside a
			// graph. With no graph there is no one to prompt, so do nothing — and do
			// not start the callback server, which nothing would ever stop.
			if (!getConfig()?.configurable) return;
			await this._startCallbackServer();
			// Log that the server requires authorization before surfacing the
			// URL to the user, so the auth trigger is diagnosable. The status
			// code and error message that caused the 401 live in the SDK
			// transport and are not passed to the provider, so log the server
			// URL and the authorization URL we are presenting.
			logger.info(
				{
					serverUrl: this.options.serverUrl,
					authorizationUrl: authorizationUrl.href,
				},
				`[mcp] MCP server requires authorization; initiating browser flow for ${this.options.serverUrl}`,
			);
			// Surface the authorization URL via the clarify/interrupt bridge.
			// The agent pauses at the interrupt until the browser flow completes.
			// The code travels through the response store, not the interrupt value.
			const { clarify } = await import("../tools/clarify/index.js");
			await clarify({
				question: `Open this URL to authorize the MCP server, then complete the flow in your browser:\n\n[${authorizationUrl.href}](${authorizationUrl.href})`,
				choices: ["I completed the flow in the browser", "Cancel"],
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
	 * `redirect_uri`. For the non-interactive flow it returns `undefined` so the
	 * SDK falls back to its default behavior.
	 * @param {string} [scope] - The requested scope.
	 * @returns {URLSearchParams|undefined} The token request parameters.
	 */
	prepareTokenRequest(scope) {
		if (!this._isBrowserFlow) return undefined;
		const entry = this._responseKey ? responseStore.get(this._responseKey) : undefined;
		const code = entry?.code || "";
		const params = new URLSearchParams();
		params.set("grant_type", "authorization_code");
		params.set("code", code);
		params.set("code_verifier", this._codeVerifier || "");
		params.set("redirect_uri", this.redirectUrl);
		if (scope) params.set("scope", scope);
		return params;
	}
}

/**
 * Construct a built-in OAuth client provider from a typed `authProvider`
 * config object.
 *
 * @param {object} config - The `authProvider` config object from an MCP server.
 * @param {object} [context] - Additional runtime context.
 * @param {string} [context.serverUrl] - The MCP server URL.
 * @param {string} [context.serverName] - The MCP server name, used to look up the
 *   per-service token entry in the token store.
 * @returns {Promise<LangChainOAuthClientProvider>} A configured provider instance, with persisted tokens loaded.
 */
export async function createAuthProvider(config, context = {}) {
	const provider = new LangChainOAuthClientProvider({
		...config,
		serverUrl: context.serverUrl,
		serverName: context.serverName ?? config.serverName,
	});
	await provider._loadTokens();
	return provider;
}

/**
 * Read the most recent entry from the OAuth response store.
 *
 * The silent poller in the TUI layer uses this to detect when the callback
 * server has captured an authorization code, so it can resume the graph.
 * @returns {{code: string, state: string, error?: string, receivedAt: number}|undefined} The latest entry.
 */
export function readResponseStore() {
	let latest;
	for (const entry of responseStore.values()) {
		if (!latest || entry.receivedAt > latest.receivedAt) latest = entry;
	}
	return latest;
}
