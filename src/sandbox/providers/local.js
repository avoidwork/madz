import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";

/**
 * Create the local sandbox provider. Delegates to the local filesystem
 * and (for exec) the existing restrictedProcess infrastructure.
 *
 * The local provider is the default and the only provider that requires
 * no external SDK. It establishes the interface pattern for cloud providers.
 * @returns {object} A provider implementing exec, read, write, destroy
 */
export function createLocalProvider() {
	return {
		/**
		 * Execute a command in the local environment.
		 * @param {string} command - Shell command to execute
		 * @param {object} [options] - Execution options (cwd, timeout, env)
		 * @returns {Promise<{ stdout: string, stderr: string, exitCode: number }>}
		 */
		async exec(command, options = {}) {
			const { execSync } = await import("node:child_process");
			try {
				const stdout = execSync(command, {
					encoding: "utf-8",
					timeout: options.timeout ?? 30000,
					cwd: options.cwd,
					env: { ...process.env, ...options.env },
				});
				return { stdout, stderr: "", exitCode: 0 };
			} catch (err) {
				return {
					stdout: err.stdout ?? "",
					stderr: err.stderr ?? err.message,
					exitCode: err.status ?? 1,
				};
			}
		},

		/**
		 * Read a file from the local filesystem.
		 * @param {string} path - Absolute or relative file path
		 * @returns {Promise<string>} File content
		 */
		async read(path) {
			return readFile(path, "utf-8");
		},

		/**
		 * Write content to a file on the local filesystem.
		 * @param {string} path - Absolute or relative file path
		 * @param {string} content - Content to write
		 * @returns {Promise<void>}
		 */
		async write(path, content) {
			await mkdir(dirname(path), { recursive: true });
			await writeFile(path, content, "utf-8");
		},

		/**
		 * Destroy the provider (no-op for local).
		 * @returns {Promise<void>}
		 */
		async destroy() {
			// No-op: local execution has nothing to tear down.
		},
	};
}
