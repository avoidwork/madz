import { resolve, sep } from "node:path";
import { resolvePath } from "../sandbox/pathResolver.js";

/**
 * Error thrown when a write targets a path under a read-only memory namespace.
 * The message names the namespace as declared, never the resolved filesystem
 * path, so a lower-privileged caller learns the policy but not the layout.
 */
export class ReadOnlyNamespaceError extends Error {
	/**
	 * @param {string} namespace - The declared namespace path that refused the write
	 */
	constructor(namespace) {
		super(`Memory namespace "${namespace}" is read-only`);
		this.name = "ReadOnlyNamespaceError";
		this.code = "EREADONLYNS";
	}
}

/**
 * Check whether `target` equals `root` or lives beneath it.
 * @param {string} root - Absolute, normalised root path
 * @param {string} target - Absolute, normalised candidate path
 * @returns {boolean} True when contained
 */
function isInside(root, target) {
	const prefix = root.endsWith(sep) ? root : root + sep;
	return target === root || target.startsWith(prefix);
}

/**
 * Resolve a declared namespace path to its real absolute location, falling
 * back to its lexical form when it cannot be resolved. Namespace paths are
 * relative to the memory directory.
 * @param {string} nsPath - Declared namespace path (relative to memoryDir)
 * @param {string} memoryDir - Absolute memory directory
 * @returns {string} Absolute path
 */
function resolveNamespace(nsPath, memoryDir) {
	const lexical = resolve(memoryDir, nsPath);
	const { realPath } = resolvePath(lexical, [memoryDir]);
	return realPath ?? lexical;
}

/**
 * Find the namespace rule that governs `realPath`: the longest matching
 * resolved prefix wins; ties are broken by declaration order.
 * @param {string} realPath - Symlink-resolved absolute path of the write target
 * @param {Array<{ path: string, readOnly: boolean }>} namespaces - Declared namespaces
 * @param {string} memoryDir - Absolute memory directory
 * @returns {{ namespace: string, readOnly: boolean } | null} The winning rule, or null
 */
function winningRule(realPath, namespaces, memoryDir) {
	let best = null;
	for (const ns of namespaces) {
		const real = resolveNamespace(ns.path, memoryDir);
		if (!isInside(real, realPath)) continue;
		if (best === null || real.length > best.real.length) {
			best = { namespace: ns.path, readOnly: ns.readOnly, real };
		}
	}
	return best === null ? null : { namespace: best.namespace, readOnly: best.readOnly };
}

/**
 * Assert that a memory write target is not under a read-only namespace.
 *
 * The path is resolved to its real location through the sandbox path resolver
 * (following symlinks, normalising `..` segments) before any comparison, so a
 * write cannot reach a read-only namespace through a relative path, a
 * traversal, or a symlink. Resolution failure fails closed: the write is
 * refused. An empty (or absent) namespace list short-circuits to allowed
 * without touching the filesystem.
 * @param {string} absPath - Absolute path of the write target
 * @param {Array<{ path: string, readOnly: boolean }>} [namespaces] - Declared namespaces
 * @param {string} memoryDir - Absolute memory directory (namespace base)
 * @throws {ReadOnlyNamespaceError} When the target is under a read-only namespace
 *   or cannot be resolved
 */
export function assertWritableMemoryPath(absPath, namespaces = [], memoryDir) {
	if (!Array.isArray(namespaces) || namespaces.length === 0) return;
	if (typeof memoryDir !== "string" || memoryDir === "") {
		throw new ReadOnlyNamespaceError("(unresolved)");
	}

	const { allowed, realPath } = resolvePath(absPath, [memoryDir]);
	if (!allowed || realPath === undefined) {
		// Unresolvable (symlink loop, permission error) or outside the memory
		// directory: fail closed.
		throw new ReadOnlyNamespaceError("(unresolved)");
	}

	const rule = winningRule(realPath, namespaces, memoryDir);
	if (rule !== null && rule.readOnly) {
		throw new ReadOnlyNamespaceError(rule.namespace);
	}
}
