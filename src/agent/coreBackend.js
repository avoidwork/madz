import { LocalShellBackend } from "deepagents";
import { enforcePolicy } from "./policyHooks.js";

/**
 * Wrap a backend with policy enforcement on mutating operations.
 * @param {LocalShellBackend} backend - The underlying backend
 * @returns {LocalShellBackend} A proxy that enforces policy hooks before write/edit/delete/append
 */
function wrapWithPolicy(backend) {
	const mutatingMethods = ["write", "edit", "delete", "append"];
	const handler = {
		get(target, prop) {
			const value = target[prop];
			if (typeof value === "function" && mutatingMethods.includes(prop)) {
				return async function (...args) {
					const operation = { action: prop };
					// Infer path from the first argument if it's a string
					if (typeof args[0] === "string") {
						operation.path = args[0];
					}
					// Infer payload metadata from remaining args
					if (args.length > 1) {
						operation.payload = { size: typeof args[1] === "string" ? args[1].length : undefined };
					}
					const result = await enforcePolicy(operation);
					if (!result.allowed) {
						throw new Error(`Policy denied: ${result.reason || "operation refused"}`);
					}
					return value.apply(target, args);
				};
			}
			return typeof value === "function" ? value.bind(target) : value;
		},
	};
	return new Proxy(backend, handler);
}

/**
 * Create a LocalShellBackend sandboxed to the current working directory.
 * @returns {LocalShellBackend}
 */
export function createCoreBackend() {
	const backend = new LocalShellBackend({
		rootDir: process.cwd(),
		virtualMode: false,
		inheritEnv: true,
	});
	return wrapWithPolicy(backend);
}
