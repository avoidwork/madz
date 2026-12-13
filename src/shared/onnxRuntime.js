/**
 * Shared ONNX runtime WASM shim.
 *
 * `@xenova/transformers` requires `onnxruntime-node` at import time via an eval
 * escape hatch, which crashes on Alpine/musl hosts (ERR_DLOPEN_FAILED). This
 * module redirects the CJS require cache so `require("onnxruntime-node")`
 * resolves to `onnxruntime-web` instead, and exposes helpers for resolving the
 * WASM directory and detecting musl hosts.
 *
 * @module shared/onnxRuntime
 */

import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

let onnxRedirected = false;

/**
 * Resolve the absolute path to the onnxruntime-web WASM directory.
 * The trailing slash is required — ORT concatenates wasmPaths + filename.
 * @returns {string} Absolute path to onnxruntime-web/dist/ with trailing slash
 */
export function getOrtWasmDir() {
	const moduleDir = dirname(fileURLToPath(import.meta.url));
	const wasmDir = join(moduleDir, "../../node_modules/onnxruntime-web/dist/");
	return wasmDir.endsWith("/") ? wasmDir : wasmDir + "/";
}

/**
 * Detect a musl libc host, where the native onnxruntime binding crashes with
 * ERR_DLOPEN_FAILED. glibc builds expose `glibcVersionRuntime`; musl builds do not.
 * @returns {boolean} True when the host C library is not glibc
 */
export function isMusl() {
	try {
		const header = process.report?.getReport?.()?.header;
		return header?.glibcVersionRuntime === undefined;
	} catch {
		// If the report is unavailable, assume the safer path (WASM).
		return true;
	}
}

/**
 * Redirect the CJS require cache so that `require("onnxruntime-node")`
 * resolves to `onnxruntime-web` instead. This must run BEFORE any
 * import of `@xenova/transformers`, because its bundle unconditionally
 * requires `onnxruntime-node` at import time via an eval escape hatch.
 * Runs once per process.
 */
export function redirectOnnxRuntime() {
	if (onnxRedirected) return;
	const require = createRequire(import.meta.url);
	const web = require("onnxruntime-web");
	const nodeMain = require.resolve("onnxruntime-node");
	require.cache[nodeMain] = {
		id: nodeMain,
		filename: nodeMain,
		loaded: true,
		exports: web,
	};
	onnxRedirected = true;
}

/**
 * Whether the ONNX runtime redirect has been applied this process.
 * @returns {boolean} True once `redirectOnnxRuntime()` has run
 */
export function isOnnxRedirected() {
	return onnxRedirected;
}
