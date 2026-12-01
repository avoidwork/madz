import { describe, it, afterEach } from "node:test";
import assert from "node:assert";
import { notifyAuthComplete, setAuthCompleteHandler } from "../../../src/mcp/authNotify.js";

describe("authNotify", () => {
	afterEach(() => setAuthCompleteHandler(null));

	it("delivers the result to the registered handler", () => {
		const seen = [];
		setAuthCompleteHandler((r) => seen.push(r));
		notifyAuthComplete({ server: "s", ok: true });
		assert.deepStrictEqual(seen, [{ server: "s", ok: true }]);
	});

	it("is a no-op when no handler is registered or after it is cleared", () => {
		const seen = [];
		setAuthCompleteHandler((r) => seen.push(r));
		setAuthCompleteHandler(null);
		assert.doesNotThrow(() => notifyAuthComplete({ server: "s", ok: true }));
		assert.deepStrictEqual(seen, []);
	});

	it("does not propagate a throwing handler", () => {
		setAuthCompleteHandler(() => {
			throw new Error("boom");
		});
		assert.doesNotThrow(() => notifyAuthComplete({ server: "s", ok: false, error: "x" }));
	});
});
