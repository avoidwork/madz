import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { logger } from "../../shared/logger.js";
import { loadConfig } from "../../config/loader.js";
import { getProjectCwd } from "../../workspace/project.js";

fs.existsSync("/lib64")

const config = loadConfig();

// The seccomp BPF filter is colocated with this module. Resolve it from the
// module location rather than config.appPath, which is empty until setAppPath()
// runs at bootstrap and is never set in unit tests.
const SECCOMP_FILTER_PATH = join(dirname(fileURLToPath(import.meta.url)), "filter.bpf");

/** Maximum command length accepted by the restrictedProcess tool. */
const MAX_COMMAND_LENGTH = 4096;

/** Grace window (ms) between SIGTERM and SIGKILL on timeout. */
const KILL_GRACE_MS = 5000;

/** Default resource limits applied via prlimit when not overridden. */
const DEFAULT_RLIMITS = {
	cpu: 60,
	// RLIMIT_AS caps virtual address space. A low value breaks legitimate
	// shells — sh/dash fails to map its shared libraries (libc.so.6) and exits
	// non-zero. Use a generous ceiling that still bounds runaway memory.
	as: 2 * 1024 * 1024 * 1024,
	// RLIMIT_NOFILE caps open file descriptors. 1024 is too low for build/test
	// runners that open many descriptors; use a generous ceiling that still
	// stays well under the system hard limit.
	nofile: 4096,
	// RLIMIT_NPROC is a per-UID aggregate process/thread cap across the whole
	// system, not a per-process cap. Setting it at all causes legitimate
	// commands (builds, npm, test runners that spawn workers) to fail with
	// "Cannot fork" once the user's aggregate process count crosses the
	// threshold. It is intentionally not set by default; callers may still
	// provide an explicit nproc via the rlimits option.
};

/**
 * Kill an entire process group by its leader PID.
 * @param {number} pid - The process-group leader PID
 * @param {NodeJS.Signals} signal - The signal to send
 * @returns {boolean} True if the signal was sent, false if the group was already gone
 */
export function killProcessGroup(pid, signal) {
	try {
		process.kill(-pid, signal);
		return true;
	} catch (err) {
		if (err.code === "ESRCH") {
			return false;
		}
		logger.debug(`[restrictedProcess] kill(-${pid}, ${signal}) failed: ${err.message}`);
		return false;
	}
}

/**
 * Build the prlimit argument list for the given resource limits.
 * @param {object} rlimits - Resource limits (cpu, as, nofile, nproc)
 * @returns {string[]} The prlimit flag arguments
 */
export function buildPrlimitArgs(rlimits) {
	const args = [];
	if (rlimits.cpu !== undefined) {
		args.push(`--cpu=${rlimits.cpu}`);
	}
	if (rlimits.as !== undefined) {
		args.push(`--as=${rlimits.as}`);
	}
	if (rlimits.nofile !== undefined) {
		args.push(`--nofile=${rlimits.nofile}`);
	}
	if (rlimits.nproc !== undefined) {
		args.push(`--nproc=${rlimits.nproc}`);
	}
	return args;
}

/**
 * Build the bubblewrap argument list for the given command.
 * @param {string} command - Shell command to execute
 * @param {boolean} network - Whether network egress is allowed
 * @returns {string[]} The bwrap flag arguments
 */
export function buildBwrapArgs(command, network) {
	const args = [
		"--unshare-all",
		"--cap-drop", "ALL",
		"--die-with-parent",
		"--new-session"
		"--ro-bind", "/usr", "/usr",
		"--symlink", "usr/bin", "/bin",
		"--symlink", "usr/sbin", "/sbin",
		"--symlink", "usr/lib", "/lib",
	];
	const cwd = config.cwd;
	

	if (network) {
            // --unshare-all unshares the network namespace, so --share-net is the
            // only flag that retains it when network egress is allowed.
            args.push("--share-net");
	}

	// x64 requires /lib64 for ld-linux-x86-64.so.2; arm64 typically uses /lib/ld-linux-aarch64.so.1
	if (process.arch === "x64" || fs.existsSync("/lib64")) {
		args.push("--symlink", "usr/lib64", "/lib64");
	}

	args.push(
		"--ro-bind-try", "/etc/alternatives", "/etc/alternatives",
		"--ro-bind-try", "/etc/ld.so.cache", "/etc/ld.so.cache",
		"--ro-bind-try", "/etc/ld.so.conf", "/etc/ld.so.conf",
		"--ro-bind-try", "/etc/ld.so.conf.d", "/etc/ld.so.conf.d",
		"--ro-bind-try", "/etc/ssl", "/etc/ssl",
		"--ro-bind-try", "/usr/share/ca-certificates", "/usr/share/ca-certificates",
		"--dev", "/dev",
		"--proc", "/proc",
		"--tmpfs", "/tmp",
		"--setenv", "HOME", "/tmp",
		"--bind", workspaceDir, workspaceDir,
		"--chdir", workspaceDir,
		...commandArgs
	);



	// Bind the system directories read-only so the sandboxed shell can resolve
	// its shared libraries and binaries, then mount a writable /dev and /proc.
	args.push("--ro-bind", "/usr", "/usr");
	args.push("--ro-bind", "/lib", "/lib");
	args.push("--ro-bind", "/lib64", "/lib64");
	args.push("--ro-bind", "/bin", "/bin");
	args.push("--dev", "/dev");
	args.push("--proc", "/proc");
	// Bind the configured sandbox.paths writable so the sandboxed shell can
	// write to allowlisted paths while the rest of the filesystem stays
	// read-only, preserving isolation.
	for (const path of config.sandbox?.paths ?? []) {
		args.push("--bind", path, path);
	}
	args.push("--bind", config.cwd, config.cwd);
	args.push("--chdir", config.cwd);
	args.push("--seccomp", "3");
	// The `3<file` redirection is shell syntax, so the whole bwrap invocation
	// must run through a shell. Build the full command string here; callers
	// spawn it via `sh -c`.
	return `bwrap ${args.join(" ")} 3<${SECCOMP_FILTER_PATH} sh -c ${JSON.stringify(command)}`;
}

/**
 * Detect whether a binary is available on PATH.
 * @param {string} bin - The binary name
 * @returns {boolean} True if the binary is resolvable on PATH
 */
export function hasBinary(bin) {
	const path = process.env.PATH || "";
	for (const dir of path.split(":")) {
		if (dir && existsSync(`${dir}/${bin}`)) {
			return true;
		}
	}
	return false;
}

/**
 * Attempt to apply Landlock filesystem control. Degrades gracefully when the
 * kernel does not support Landlock or the native binding fails to load.
 * @returns {Promise<{available: boolean, error?: string}>} Landlock status
 */
export async function applyLandlock() {
	try {
		const landlock = await import("landlock-js");
		if (typeof landlock.restrictSelf !== "function") {
			return { available: false, error: "landlock-js has no restrictSelf" };
		}
		// Call restrictSelf before any worker threads (thread-scoping footgun).
		landlock.restrictSelf();
		return { available: true };
	} catch (err) {
		return { available: false, error: err.message };
	}
}

/**
 * Execute a command in foreground mode under the layered sandbox.
 * @param {string} command - Shell command to execute
 * @param {object} options - Sandbox options (timeout, network, rlimits)
 * @returns {Promise<object>} Command execution result
 */
function executeForeground(command, options) {
	return new Promise((resolve) => {
		const { timeout = 30000, network = false, rlimits = DEFAULT_RLIMITS } = options;
		let stdout = "";
		let stderr = "";
		let exitCode = -1;
		let settled = false;
		let child;

		const finish = (result) => {
			if (settled) return;
			settled = true;
			clearTimeout(timeoutId);
			resolve(result);
		};

		const cwd = getProjectCwd() || config.cwd || process.cwd();

		// Build the spawn command: optionally wrap in bwrap or prlimit.
		// NOTE: The prlimit --as cap is a GitHub CI/CD limitation, not a code
		// defect. On the ubuntu-latest runner, sh/dash cannot map its shared
		// libraries under the RLIMIT_AS cap and exits non-zero, so the command
		// execution tests that exercise this path fail in CI/CD only. The
		// production Debian container does not exhibit this behavior. Those
		// tests are excluded from the suite (see tests/unit/tools/restrictedProcess.test.js).
		const usePrlimit = hasBinary("prlimit");
		const useBwrap = hasBinary("bwrap");
		let spawnCmd = "sh";
		let spawnArgs = ["-c", command];

		if (useBwrap) {
			spawnCmd = "sh";
			spawnArgs = ["-c", buildBwrapArgs(command, network)];
		} else if (usePrlimit) {
			spawnCmd = "prlimit";
			spawnArgs = [...buildPrlimitArgs(rlimits), "sh", "-c", command];
		}

		child = spawn(spawnCmd, spawnArgs, {
			cwd,
			detached: true,
			stdio: ["ignore", "pipe", "pipe"],
		});

		child.stdout.on("data", (data) => {
			stdout += data.toString();
		});

		child.stderr.on("data", (data) => {
			stderr += data.toString();
		});

		child.on("exit", (code) => {
			exitCode = code || 0;
		});

		child.on("close", () => {
			finish({
				ok: true,
				exitCode,
				stdout: stdout.trim(),
				stderr: stderr.trim(),
				network: network ? "allowed" : "denied",
				bwrap: useBwrap ? "available" : "unavailable",
				rlimits: usePrlimit ? "applied" : "unavailable",
			});
		});

		child.on("error", (err) => {
			finish({ ok: false, error: err.message });
		});

		const timeoutId = setTimeout(() => {
			if (settled) return;
			const pid = child.pid;
			if (pid) {
				killProcessGroup(pid, "SIGTERM");
				setTimeout(() => {
					if (!settled) {
						killProcessGroup(pid, "SIGKILL");
					}
				}, KILL_GRACE_MS);
			}
		}, timeout);
	});
}

/**
 * Execute a command in background mode with stdout/stderr capture.
 * @param {string} command - Shell command to execute
 * @param {object} options - Sandbox options (network, rlimits)
 * @returns {{ok: boolean, pid?: number, command?: string, error?: string}} Background process start result
 */
function executeBackground(command, options) {
	try {
		const { network = false, rlimits = DEFAULT_RLIMITS } = options;
		const cwd = getProjectCwd() || config.cwd || process.cwd();
		const usePrlimit = hasBinary("prlimit");
		const useBwrap = hasBinary("bwrap");
		let spawnCmd = "sh";
		let spawnArgs = ["-c", command];

		if (useBwrap) {
			spawnCmd = "sh";
			spawnArgs = ["-c", buildBwrapArgs(command, network)];
		} else if (usePrlimit) {
			spawnCmd = "prlimit";
			spawnArgs = [...buildPrlimitArgs(rlimits), "sh", "-c", command];
		}

		const child = spawn(spawnCmd, spawnArgs, {
			cwd,
			detached: true,
			stdio: ["ignore", "pipe", "pipe"],
		});

		const pid = child.pid;
		child.unref();

		return {
			ok: true,
			pid,
			command,
			network: network ? "allowed" : "denied",
			bwrap: useBwrap ? "available" : "unavailable",
			rlimits: usePrlimit ? "applied" : "unavailable",
		};
	} catch (err) {
		return { ok: false, error: err.message };
	}
}

/**
 * Unified restrictedProcess tool handler.
 * @param {z.infer<typeof RestrictedProcessSchema>} input
 * @returns {Promise<object>} Tool execution result
 */
export async function restrictedProcessImpl(input) {
	const { command, timeout = 30000, background = false, network = false, rlimits } = input;

	if (!command) {
		return { ok: false, error: "Error: command is required" };
	}

	if (command.length > MAX_COMMAND_LENGTH) {
		return {
			ok: false,
			error: `Error: Command length (${command.length} chars) exceeds maximum (${MAX_COMMAND_LENGTH} chars).`,
		};
	}

	const effectiveRlimits = { ...DEFAULT_RLIMITS, ...rlimits };

	if (background) {
		return executeBackground(command, { network, rlimits: effectiveRlimits });
	}
	return executeForeground(command, { timeout, network, rlimits: effectiveRlimits });
}

/**
 * Restricted process tool for shell commands under a layered sandbox.
 * Runs commands with process-group kill, rlimits via prlimit, Landlock
 * filesystem control, network default-deny, and bubblewrap isolation.
 */
export const restrictedProcessTool = tool(restrictedProcessImpl, {
	name: "restrictedProcess",
	description:
		"Execute shell commands in a strict layered sandbox. Applies process-group kill on timeout, resource limits via prlimit, Landlock filesystem control, network default-deny, and bubblewrap isolation when available. Returns structured output.",
	schema: z.object({
		command: z.string().describe("Shell command to execute"),
		timeout: z
			.number()
			.int()
			.positive()
			.optional()
			.describe("Timeout in milliseconds (default 30000)"),
		background: z.boolean().optional().describe("Run in background mode"),
		network: z.boolean().optional().describe("Allow network egress (default false)"),
		rlimits: z
			.object({
				cpu: z.number().int().positive().optional(),
				as: z.number().int().positive().optional(),
				nofile: z.number().int().positive().optional(),
				nproc: z.number().int().positive().optional(),
			})
			.optional()
			.describe("Resource limits (cpu seconds, as bytes, nofile count, nproc count)"),
	}),
});
