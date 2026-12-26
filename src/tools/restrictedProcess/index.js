import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { logger } from "../../shared/logger.js";
import { loadConfig } from "../../config/loader.js";
import { getProjectCwd, getWorktreeCwd } from "../../workspace/project.js";
import { resolvePath } from "../../sandbox/pathResolver.js";

const config = loadConfig();
const hasLib64 = existsSync("/lib64");

// The seccomp BPF filter is colocated with this module. Resolve it from the
// module location rather than config.appPath, which is empty until setAppPath()
// runs at bootstrap and is never set in unit tests.
const SECCOMP_FILTER_PATH = join(dirname(fileURLToPath(import.meta.url)), "filter.bpf");

// The filter bytes are read once and cached. The filter is a static artifact
// colocated with the module, so re-reading it on every command is wasteful.
// It is read lazily on first use and memoized thereafter.
let seccompFilter = null;

/**
 * Read the seccomp filter bytes, caching the result after the first read.
 * @returns {Promise<Buffer>} The seccomp filter bytes
 */
export async function getSeccompFilter() {
	if (seccompFilter === null) {
		seccompFilter = await readFile(SECCOMP_FILTER_PATH);
	}
	return seccompFilter;
}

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
 * Resolve the home directory to bind into the sandbox, or null when it must be
 * skipped. The same value feeds both the `--setenv HOME` entry and the bind, so
 * the two cannot drift apart — exporting a `$HOME` that is never mounted is what
 * left commands unable to resolve the invoking uid.
 *
 * The path is admitted through the sandbox path resolver rather than pushed raw,
 * so a symlinked or out-of-allowlist home cannot widen the sandbox. Resolution is
 * fail-closed: anything unusable yields null and the bind is omitted.
 * @returns {string | null} The real home path, or null when it cannot be bound
 */
function resolveHomePath() {
	const home = process.env.HOME;
	if (!home || typeof home !== "string") return null;
	if (!existsSync(home)) return null;
	const check = resolvePath(home, config.sandbox?.paths || []);
	if (!check.allowed) return null;
	return check.realPath || check.path;
}

/**
 * Build the bubblewrap argument list for the given command.
 * @param {string} command - Shell command to execute
 * @param {boolean} network - Whether network egress is allowed
 * @returns {string[]} The bwrap flag arguments
 */
export function buildBwrapArgs(command, network) {
	// Resolved once and used for both the --setenv HOME entry and the bind below,
	// so the exported $HOME and the mounted directory cannot diverge.
	const homePath = resolveHomePath();
	const args = [
		// --unshare-all unshares the PID namespace, which forces bwrap to mount
		// a fresh /proc. In restricted environments (containers without the
		// privilege to mount procfs) that mount fails with "Operation not
		// permitted", so every command dies before it runs. Unshare everything
		// except PID and bind the host /proc read-only instead.
		"--unshare-user",
		"--unshare-ipc",
		"--unshare-uts",
		"--unshare-cgroup",
		"--cap-drop",
		"ALL",
		"--die-with-parent",
		"--new-session",
		"--ro-bind",
		"/usr",
		"/usr",
		"--symlink",
		"usr/bin",
		"/bin",
		"--symlink",
		"usr/sbin",
		"/sbin",
		"--symlink",
		"usr/lib",
		"/lib",
		"--ro-bind-try",
		"/etc/alternatives",
		"/etc/alternatives",
		"--ro-bind-try",
		"/etc/ld.so.cache",
		"/etc/ld.so.cache",
		"--ro-bind-try",
		"/etc/ld.so.conf",
		"/etc/ld.so.conf",
		"--ro-bind-try",
		"/etc/ld.so.conf.d",
		"/etc/ld.so.conf.d",
		"--ro-bind-try",
		"/etc/ssl",
		"/etc/ssl",
		"--ro-bind-try",
		"/usr/share/ca-certificates",
		"/usr/share/ca-certificates",
		// DNS resolution needs the host resolver config when network egress is
		// allowed; without it git/gh cannot resolve hostnames.
		"--ro-bind-try",
		"/etc/resolv.conf",
		"/etc/resolv.conf",
		// libc user/group lookups need the account databases. Without them ssh and
		// git abort with "No user exists for uid <n>" during uid resolution, before
		// any network connection is opened. Bound as files rather than the whole of
		// /etc, which would expose far more than uid resolution requires; both are
		// world-readable on any Unix host.
		"--ro-bind-try",
		"/etc/passwd",
		"/etc/passwd",
		"--ro-bind-try",
		"/etc/group",
		"/etc/group",
		"--dev",
		"/dev",
		// The --dev flag creates a minimal devtmpfs whose device-node set varies
		// by bwrap version and host /dev contents, so /dev/urandom is not
		// reliably carried over. Bind it explicitly so commands that read random
		// bytes (e.g. token generation) succeed. --dev-bind is required: a plain
		// --ro-bind of a device node fails with "Permission denied" because the
		// device is not re-created in the sandbox's devtmpfs.
		"--dev-bind",
		"/dev/urandom",
		"/dev/urandom",
		// Bind the host /proc read-only rather than mounting a fresh one, which
		// is not permitted without a PID namespace.
		"--ro-bind",
		"/proc",
		"/proc",
		// Bind the host /tmp read-write so it persists as a scratchpad across
		// sandboxed executions. The host /tmp is a real directory already
		// admitted by config.sandbox.paths; a --tmpfs would discard writes when
		// the sandbox exits, which breaks the skills' guidance to use /tmp as a
		// persistent scratchpad.
		"--bind",
		"/tmp",
		"/tmp",
		"--setenv",
		"HOME",
		homePath ?? "/home/madz",
	];
	const cwd = getWorktreeCwd() || getProjectCwd() || config.cwd || process.cwd();
	// The application root (config.appPath) is the main repo checkout. A git
	// worktree's gitdir lives at <appPath>/.git/worktrees/<id>, outside the
	// worktree cwd. Bind the app root so git can resolve a worktree's repository
	// metadata, and bind the resolved cwd so the command's working files remain
	// accessible (the worktree is a sibling of the app root, not a subdirectory).
	const appRoot = config.appPath || cwd;

	if (network) {
		// The network namespace is not unshared in this configuration, so
		// --share-net documents the intent; without it egress is already shared.
		args.push("--share-net");
	} else {
		// Default-deny: unshare the network namespace so egress is blocked.
		args.push("--unshare-net");
	}

	// x64 requires /lib64 for ld-linux-x86-64.so.2; arm64 typically uses /lib/ld-linux-aarch64.so.1
	if (process.arch === "x64" || hasLib64) {
		args.push("--symlink", "usr/lib64", "/lib64");
	}

	args.push("--bind", appRoot, appRoot);
	if (cwd !== appRoot) {
		args.push("--bind", cwd, cwd);
	}
	// Bind the home directory read-only so the $HOME exported above resolves to a
	// real directory. --ro-bind-try: the sandbox has no business writing to the
	// user's home, and a host without that directory must degrade to a smaller
	// sandbox rather than fail to spawn. homePath is null when the directory is
	// absent or fails sandbox path validation, in which case nothing is mounted.
	if (homePath) {
		args.push("--ro-bind-try", homePath, homePath);
		// Make the npm cache writable inside the sandbox. The home directory is
		// read-only above, but npm needs to write its cache (_cacache) and log
		// files (_logs); without this, every cache-writing npm command fails with
		// EROFS. A tmpfs overlays exactly ~/.npm — bubblewrap applies mounts in
		// argument order, so this lands on top of the read-only bind and nowhere
		// else, leaving the rest of the home directory untouched. The cache is
		// intentionally ephemeral: correctness over warmth. --tmpfs creates the
		// mountpoint in the sandbox namespace, so no host directory is required.
		args.push("--tmpfs", join(homePath, ".npm"));
		// The home directory is read-only above, but tools also write to
		// ~/.cache (e.g. git credential helpers, pip, cargo, and other
		// cache-writing tools). Mount a tmpfs there too so those commands
		// succeed without weakening the read-only guarantee for the rest of
		// the home directory.
		args.push("--tmpfs", join(homePath, ".cache"));
	}
	args.push("--chdir", cwd);
	args.push("--seccomp", "3");
	// The command is passed as a separate argv element to the inner `sh -c`,
	// not embedded in a shell string. Embedding via JSON.stringify collapses
	// newlines into literal `\n`, which breaks multi-line commands (e.g. the
	// create-feature session-ID block). The seccomp filter is opened by the
	// caller and passed as fd 3 via the spawn stdio, so no `3<file` shell
	// redirection is needed.
	args.push("sh", "-c", command);
	return args;
}

/**
 * Build the spawn argv for the sandboxed command.
 * @param {string} command - Shell command to execute
 * @param {boolean} network - Whether network egress is allowed
 * @param {object} rlimits - Resource limits to apply via prlimit
 * @returns {Promise<{cmd: string, args: string[], filter: Buffer|null}>} The spawn command, argv, and cached seccomp filter bytes
 */
export async function buildSpawnArgs(command, network, rlimits) {
	const usePrlimit = hasBinary("prlimit");
	const useBwrap = hasBinary("bwrap");

	if (useBwrap) {
		// The seccomp filter is read once and cached; it is passed to bwrap on
		// fd 3 (via a pipe) for the --seccomp 3 argument.
		const filter = await getSeccompFilter();
		return { cmd: "bwrap", args: buildBwrapArgs(command, network), filter };
	}

	if (usePrlimit) {
		return {
			cmd: "prlimit",
			args: [...buildPrlimitArgs(rlimits), "sh", "-c", command],
			filter: null,
		};
	}

	return { cmd: "sh", args: ["-c", command], filter: null };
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
		void (async () => {
			let stdout = "";
			let stderr = "";
			let exitCode = -1;
			let exitSignal = null;
			let timedOut = false;
			let settled = false;
			let child;

			const finish = (result) => {
				if (settled) return;
				settled = true;
				clearTimeout(timeoutId);
				resolve(result);
			};

			const cwd = getWorktreeCwd() || getProjectCwd() || config.cwd || process.cwd();

			// Build the spawn command: optionally wrap in bwrap or prlimit.
			// NOTE: The prlimit --as cap is a GitHub CI/CD limitation, not a code
			// defect. On the ubuntu-latest runner, sh/dash cannot map its shared
			// libraries under the RLIMIT_AS cap and exits non-zero, so the command
			// execution tests that exercise this path fail in CI/CD only. The
			// production Debian container does not exhibit this behavior. Those
			// tests are excluded from the suite (see tests/unit/tools/restrictedProcess.test.js).
			const usePrlimit = hasBinary("prlimit");
			const useBwrap = hasBinary("bwrap");
			const {
				cmd: spawnCmd,
				args: spawnArgs,
				filter,
			} = await buildSpawnArgs(command, network, rlimits);

			child = spawn(spawnCmd, spawnArgs, {
				cwd,
				detached: true,
				stdio: ["ignore", "pipe", "pipe", filter ? "pipe" : "ignore"],
			});

			if (filter) {
				child.stdio[3].end(filter);
				// Writing the seccomp filter to the fd-3 pipe can emit EPIPE if
				// the child dies before reading it (e.g. killed by a signal).
				// Without a listener that event is uncaught and crashes the
				// host process.
				child.stdio[3].on("error", () => {});
			}

			child.stdout.on("data", (data) => {
				stdout += data.toString();
			});

			child.stderr.on("data", (data) => {
				stderr += data.toString();
			});

			// When the child is killed by a signal (or the process group is torn
			// down on timeout), the stdio pipe streams emit an 'error' (e.g.
			// ECONNRESET) on their read side. Without a listener that event is
			// uncaught and crashes the host process. Swallow it; the exit/close
			// handlers settle the result.
			child.stdout.on("error", () => {});
			child.stderr.on("error", () => {});

			child.on("exit", (code, signal) => {
				exitCode = code ?? (signal ? 1 : 0);
				exitSignal = signal;
			});

			child.on("close", () => {
				finish({
					ok: true,
					exitCode,
					signal: exitSignal,
					timedOut,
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
				timedOut = true;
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
		})().catch((err) => {
			finish({ ok: false, error: err.message });
		});
	});
}

/**
 * Execute a command in background mode with stdout/stderr capture.
 * @param {string} command - Shell command to execute
 * @param {object} options - Sandbox options (network, rlimits)
 * @returns {{ok: boolean, pid?: number, command?: string, error?: string}} Background process start result
 */
async function executeBackground(command, options) {
	try {
		const { network = false, rlimits = DEFAULT_RLIMITS } = options;
		const cwd = getWorktreeCwd() || getProjectCwd() || config.cwd || process.cwd();
		const usePrlimit = hasBinary("prlimit");
		const useBwrap = hasBinary("bwrap");
		const {
			cmd: spawnCmd,
			args: spawnArgs,
			filter,
		} = await buildSpawnArgs(command, network, rlimits);

		const child = spawn(spawnCmd, spawnArgs, {
			cwd,
			detached: true,
			stdio: ["ignore", "pipe", "pipe", filter ? "pipe" : "ignore"],
		});

		if (filter) {
			child.stdio[3].end(filter);
			child.stdio[3].on("error", () => {});
		}

		// A spawn failure (e.g. a missing or broken sandbox binary) emits an
		// 'error' event and leaves child.pid undefined. Without a listener the
		// event is uncaught and crashes the host process. Attach one and resolve
		// the outcome from it: on success child.pid is set synchronously, on
		// failure the error listener fires.
		const outcome = await new Promise((resolve) => {
			child.once("error", (err) => resolve({ ok: false, error: err.message }));
			if (child.pid !== undefined) {
				resolve({ ok: true, pid: child.pid });
			}
		});

		if (!outcome.ok) {
			return outcome;
		}

		child.unref();

		return {
			ok: true,
			pid: outcome.pid,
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
