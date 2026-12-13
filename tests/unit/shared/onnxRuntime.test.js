import { describe, it } from "node:test";
import assert from "node:assert";
import { getOrtWasmDir, isMusl } from "../../../src/shared/onnxRuntime.js";

describe("onnxRuntime shim", () => {
	it("getOrtWasmDir returns a path ending in a slash", () => {
		const dir = getOrtWasmDir();
		assert.ok(dir.endsWith("/"), `expected trailing slash, got: ${dir}`);
		assert.ok(dir.includes("onnxruntime-web"), `expected onnxruntime-web in path, got: ${dir}`);
	});

	it("isMusl returns a boolean", () => {
		assert.strictEqual(typeof isMusl(), "boolean");
	});

	it("isMusl reports false on this glibc host", () => {
		// On a glibc host, glibcVersionRuntime is defined, so isMusl() is false.
		assert.strictEqual(isMusl(), false);
	});
});
