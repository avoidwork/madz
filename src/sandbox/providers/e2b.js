/**
 * E2B cloud sandbox provider adapter.
 *
 * Uses the @e2b/code-interpreter SDK to create isolated Firecracker VMs
 * with full network access, package installation, and filesystem isolation.
 *
 * Credentials: E2B_API_KEY environment variable (never stored in config).
 */

import { SandboxBackend } from "./base.js";
import { logger } from "../../shared/logger.js";

/**
 * @typedef {import("./base.js").CloudSandboxConfig} CloudSandboxConfig
 * @typedef {import("./base.js").SandboxExecuteResult} SandboxExecuteResult
 * @typedef {import("./base.js").SandboxFile} SandboxFile
 */

export class E2BBackend extends SandboxBackend {
	/**
	 * @param {CloudSandboxConfig & { apiKey?: string }} config - E2B configuration
	 */
	constructor(config) {
		super(config);
		this._apiKey = config.apiKey || process.env.E2B_API_KEY;
		this._sandbox = null;
	}

	/**
	 * Create an E2B sandbox instance.
	 * @returns {Promise<void>}
	 */
	async create() {
		if (!this._apiKey) {
			throw new Error("E2B API key required: set E2B_API_KEY environment variable");
		}

		// Dynamic import to avoid requiring the SDK when E2B is not configured
		const { Sandbox } = await import("@e2b/code-interpreter");

		const createOptions = {
			apiKey: this._apiKey,
			timeoutMs: (this.config.ttl ?? 3600) * 1000,
		};

		if (this.config.template) {
			createOptions.template = this.config.template;
		}

		if (this.config.env && Object.keys(this.config.env).length > 0) {
			createOptions.envs = this.config.env;
		}

		this._sandbox = await Sandbox.create(createOptions);
		this._sandboxId = this._sandbox.sandboxId;
		this.startTtl();

		logger.info({ provider: "e2b", sandboxId: this._sandboxId }, "[sandbox] E2B sandbox created");
	}

	/**
	 * @param {string} command
	 * @param {import("./base.js").SandboxExecuteOptions} options
	 * @returns {Promise<SandboxExecuteResult>}
	 */
	async _execute(command, options = {}) {
		const execOptions = {
			timeoutMs: options.timeout ?? this.config.timeout ?? 120_000,
		};

		if (options.cwd) {
			execOptions.cwd = options.cwd;
		}

		if (options.env) {
			execOptions.envs = { ...this.config.env, ...options.env };
		}

		const execution = await this._sandbox.runCode(command, execOptions);

		return {
			exitCode: execution.error ? 1 : 0,
			stdout: execution.logs?.stdout?.join("\n") ?? "",
			stderr: execution.error
				? (execution.error.value ?? execution.error.toString())
				: (execution.logs?.stderr?.join("\n") ?? ""),
			timedOut: execution.error?.name === "TimeoutError",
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
			await this._sandbox.files.write(file.path, content);
		}

		logger.debug({ provider: "e2b", count: files.length }, "[sandbox] Files uploaded to E2B");
	}

	/**
	 * @param {string[]} paths
	 * @returns {Promise<SandboxFile[]>}
	 */
	async _downloadFiles(paths) {
		const results = [];
		for (const p of paths) {
			try {
				const content = await this._sandbox.files.read(p);
				results.push({ path: p, content });
			} catch (err) {
				logger.warn(
					{ provider: "e2b", path: p, error: err.message },
					"[sandbox] Failed to download file from E2B",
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
			await this._sandbox.close();
			this._sandbox = null;
			logger.info(
				{ provider: "e2b", sandboxId: this._sandboxId },
				"[sandbox] E2B sandbox destroyed",
			);
		}
	}
}
