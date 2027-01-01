/**
 * Daytona cloud sandbox provider adapter.
 *
 * Uses the @daytonaio/sdk to create isolated development environments
 * with package installation, network access, and filesystem isolation.
 *
 * Credentials: DAYTONA_API_KEY environment variable (never stored in config).
 */

import { SandboxBackend } from "./base.js";
import { logger } from "../../shared/logger.js";

/**
 * @typedef {import("./base.js").CloudSandboxConfig} CloudSandboxConfig
 * @typedef {import("./base.js").SandboxExecuteResult} SandboxExecuteResult
 * @typedef {import("./base.js").SandboxFile} SandboxFile
 */

export class DaytonaBackend extends SandboxBackend {
	/**
	 * @param {CloudSandboxConfig & { apiKey?: string, apiUrl?: string, target?: string }} config
	 */
	constructor(config) {
		super(config);
		this._apiKey = config.apiKey || process.env.DAYTONA_API_KEY;
		this._apiUrl = config.apiUrl || process.env.DAYTONA_API_URL;
		this._target = config.target || process.env.DAYTONA_TARGET;
		this._client = null;
		this._sandbox = null;
	}

	/**
	 * Create a Daytona sandbox instance.
	 * @returns {Promise<void>}
	 */
	async create() {
		if (!this._apiKey) {
			throw new Error("Daytona API key required: set DAYTONA_API_KEY environment variable");
		}

		// Dynamic import to avoid requiring the SDK when Daytona is not configured
		const { Daytona } = await import("@daytonaio/sdk");

		const clientOptions = {
			apiKey: this._apiKey,
		};
		if (this._apiUrl) clientOptions.apiUrl = this._apiUrl;
		if (this._target) clientOptions.target = this._target;

		this._client = new Daytona(clientOptions);

		const sandboxOptions = {
			autoStopInterval: this.config.ttl ?? 3600,
			autoArchiveInterval: (this.config.ttl ?? 3600) * 2,
		};

		if (this.config.template) {
			sandboxOptions.image = this.config.template;
		}

		if (this.config.env && Object.keys(this.config.env).length > 0) {
			sandboxOptions.env = this.config.env;
		}

		this._sandbox = await this._client.create(sandboxOptions);
		this._sandboxId = this._sandbox.id;
		this.startTtl();

		logger.info(
			{ provider: "daytona", sandboxId: this._sandboxId },
			"[sandbox] Daytona sandbox created",
		);
	}

	/**
	 * @param {string} command
	 * @param {import("./base.js").SandboxExecuteOptions} options
	 * @returns {Promise<SandboxExecuteResult>}
	 */
	async _execute(command, options = {}) {
		const execOptions = {};

		if (options.cwd) {
			execOptions.workingDir = options.cwd;
		}

		if (options.env) {
			execOptions.envs = { ...this.config.env, ...options.env };
		}

		const result = await this._sandbox.sandbox.execCommand(command, execOptions);

		return {
			exitCode: result.exitCode ?? 0,
			stdout: result.stdout ?? "",
			stderr: result.stderr ?? "",
			timedOut: false,
		};
	}

	/**
	 * @param {SandboxFile[]} files
	 * @returns {Promise<void>}
	 */
	async _uploadFiles(files) {
		for (const file of files) {
			const content = Buffer.isBuffer(file.content)
				? file.content
				: Buffer.from(file.content, "utf-8");
			await this._sandbox.fs.writeFile(file.path, content);
		}

		logger.debug(
			{ provider: "daytona", count: files.length },
			"[sandbox] Files uploaded to Daytona",
		);
	}

	/**
	 * @param {string[]} paths
	 * @returns {Promise<SandboxFile[]>}
	 */
	async _downloadFiles(paths) {
		const results = [];
		for (const p of paths) {
			try {
				const content = await this._sandbox.fs.readFile(p);
				results.push({ path: p, content });
			} catch (err) {
				logger.warn(
					{ provider: "daytona", path: p, error: err.message },
					"[sandbox] Failed to download file from Daytona",
				);
			}
		}
		return results;
	}

	/**
	 * @returns {Promise<void>}
	 */
	async _destroy() {
		if (this._sandbox) {
			await this._sandbox.stop();
			this._sandbox = null;
			logger.info(
				{ provider: "daytona", sandboxId: this._sandboxId },
				"[sandbox] Daytona sandbox destroyed",
			);
		}
	}
}
