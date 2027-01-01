/**
 * Abstract base class for cloud sandbox providers.
 *
 * Conforms to the deepagents SandboxBackendProtocolV2 interface:
 * - `execute(command, options)` — run a command in the remote sandbox
 * - `uploadFiles(files)` — seed input files into the sandbox
 * - `downloadFiles(paths)` — retrieve artifacts from the sandbox
 * - `destroy()` — tear down the sandbox environment
 *
 * Subclasses implement the provider-specific SDK calls. The base class
 * handles lifecycle management, TTL enforcement, and input validation.
 */

import { logger } from "../../shared/logger.js";

/**
 * @typedef {Object} SandboxExecuteOptions
 * @property {number} [timeout] - Execution timeout in milliseconds
 * @property {string} [cwd] - Working directory inside the sandbox
 * @property {Record<string, string>} [env] - Environment variables
 */

/**
 * @typedef {Object} SandboxExecuteResult
 * @property {number} exitCode - Process exit code
 * @property {string} stdout - Standard output
 * @property {string} stderr - Standard error
 * @property {boolean} timedOut - Whether execution timed out
 */

/**
 * @typedef {Object} SandboxFile
 * @property {string} path - Absolute path inside the sandbox
 * @property {string|Buffer} content - File content
 */

/**
 * @typedef {Object} CloudSandboxConfig
 * @property {string} provider - Provider identifier (e2b, daytona, modal, runloop, deno, agentcore)
 * @property {number} [ttl] - Sandbox TTL in seconds (default: 3600)
 * @property {"thread"|"assistant"|"static"} [scope] - Lifecycle scoping
 * @property {Record<string, string>} [env] - Default environment variables
 * @property {string} [template] - Provider-specific template/image
 * @property {number} [timeout] - Default execution timeout in ms
 */

export class SandboxBackend {
	/**
	 * @param {CloudSandboxConfig} config - Sandbox configuration
	 */
	constructor(config) {
		if (!config || !config.provider) {
			throw new Error("SandboxBackend requires a provider configuration");
		}
		this.config = config;
		this._sandboxId = null;
		this._destroyed = false;
		this._ttlTimer = null;
	}

	/** The provider identifier. @returns {string} */
	get provider() {
		return this.config.provider;
	}

	/** Whether the sandbox has been destroyed. @returns {boolean} */
	get destroyed() {
		return this._destroyed;
	}

	/** The sandbox instance ID (provider-specific). @returns {string|null} */
	get sandboxId() {
		return this._sandboxId;
	}

	/**
	 * Validate a command string before execution.
	 * Rejects empty commands and commands exceeding length limits.
	 * @param {string} command - The command to validate
	 * @throws {Error} When the command is invalid
	 */
	validateCommand(command) {
		if (typeof command !== "string" || command.trim().length === 0) {
			throw new Error("Sandbox command must be a non-empty string");
		}
		if (command.length > 1_000_000) {
			throw new Error("Sandbox command exceeds maximum length (1MB)");
		}
	}

	/**
	 * Validate file paths before upload/download.
	 * Rejects paths attempting directory traversal.
	 * @param {string[]} paths - File paths to validate
	 * @throws {Error} When a path is invalid
	 */
	validatePaths(paths) {
		for (const p of paths) {
			if (typeof p !== "string" || p.length === 0) {
				throw new Error("Sandbox file path must be a non-empty string");
			}
			if (p.includes("..")) {
				throw new Error(`Sandbox file path contains directory traversal: ${p}`);
			}
		}
	}

	/**
	 * Start the TTL countdown. When the TTL expires, the sandbox is
	 * automatically destroyed.
	 */
	startTtl() {
		const ttl = this.config.ttl ?? 3600;
		if (ttl <= 0) return; // No TTL = no auto-destroy
		this._ttlTimer = setTimeout(() => {
			logger.info(
				{ provider: this.provider, sandboxId: this._sandboxId },
				"[sandbox] TTL expired, destroying sandbox",
			);
			this.destroy().catch((err) => {
				logger.error({ error: err.message }, "[sandbox] TTL destroy failed");
			});
		}, ttl * 1000);
		// Allow the process to exit without waiting for the timer
		if (this._ttlTimer.unref) this._ttlTimer.unref();
	}

	/**
	 * Create the remote sandbox environment.
	 * Must be implemented by subclasses.
	 * @returns {Promise<void>}
	 */
	async create() {
		throw new Error("SandboxBackend.create() must be implemented by subclass");
	}

	/**
	 * Execute a command in the remote sandbox.
	 * Must be implemented by subclasses.
	 * @param {string} command - Command to execute
	 * @param {SandboxExecuteOptions} [options] - Execution options
	 * @returns {Promise<SandboxExecuteResult>}
	 */
	async execute(command, options = {}) {
		this.validateCommand(command);
		if (this._destroyed) {
			throw new Error("Cannot execute on a destroyed sandbox");
		}
		return this._execute(command, options);
	}

	/**
	 * Upload files into the sandbox.
	 * Must be implemented by subclasses.
	 * @param {SandboxFile[]} files - Files to upload
	 * @returns {Promise<void>}
	 */
	async uploadFiles(files) {
		if (!Array.isArray(files) || files.length === 0) return;
		this.validatePaths(files.map((f) => f.path));
		if (this._destroyed) {
			throw new Error("Cannot upload to a destroyed sandbox");
		}
		return this._uploadFiles(files);
	}

	/**
	 * Download files from the sandbox.
	 * Must be implemented by subclasses.
	 * @param {string[]} paths - File paths to download
	 * @returns {Promise<SandboxFile[]>}
	 */
	async downloadFiles(paths) {
		if (!Array.isArray(paths) || paths.length === 0) return [];
		this.validatePaths(paths);
		if (this._destroyed) {
			throw new Error("Cannot download from a destroyed sandbox");
		}
		return this._downloadFiles(paths);
	}

	/**
	 * Destroy the sandbox and release resources.
	 * Must be implemented by subclasses.
	 * @returns {Promise<void>}
	 */
	async destroy() {
		if (this._destroyed) return;
		this._destroyed = true;
		if (this._ttlTimer) {
			clearTimeout(this._ttlTimer);
			this._ttlTimer = null;
		}
		return this._destroy();
	}

	// --- Abstract methods for subclasses ---

	/** @returns {Promise<void>} */
	async _execute(_command, _options) {
		throw new Error("_execute() must be implemented by subclass");
	}

	/** @returns {Promise<void>} */
	async _uploadFiles(_files) {
		throw new Error("_uploadFiles() must be implemented by subclass");
	}

	/** @returns {Promise<SandboxFile[]>} */
	async _downloadFiles(_paths) {
		throw new Error("_downloadFiles() must be implemented by subclass");
	}

	/** @returns {Promise<void>} */
	async _destroy() {
		throw new Error("_destroy() must be implemented by subclass");
	}
}
