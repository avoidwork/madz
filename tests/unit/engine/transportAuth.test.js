import { describe, it, after } from "node:test";
import assert from "node:assert";
import { createTransportAuthenticate } from "../../../src/engine/transportAuth.js";

const ORIGINAL_KEY = process.env.AUTH_API_KEY;

after(() => {
	if (ORIGINAL_KEY === undefined) delete process.env.AUTH_API_KEY;
	else process.env.AUTH_API_KEY = ORIGINAL_KEY;
});

describe("transport auth", () => {
	it("accepts a valid bearer token when AUTH_API_KEY is set", async () => {
		process.env.AUTH_API_KEY = "test-secret";
		const authenticate = createTransportAuthenticate();
		const ok = await authenticate({ authorization: "Bearer test-secret" });
		assert.strictEqual(ok, true);
	});

	it("refuses an invalid bearer token when AUTH_API_KEY is set", async () => {
		process.env.AUTH_API_KEY = "test-secret";
		const authenticate = createTransportAuthenticate();
		const ok = await authenticate({ authorization: "Bearer wrong" });
		assert.strictEqual(ok, false);
	});

	it("refuses a missing authorization header when AUTH_API_KEY is set", async () => {
		process.env.AUTH_API_KEY = "test-secret";
		const authenticate = createTransportAuthenticate();
		const ok = await authenticate({});
		assert.strictEqual(ok, false);
	});

	it("refuses a non-Bearer scheme when AUTH_API_KEY is set", async () => {
		process.env.AUTH_API_KEY = "test-secret";
		const authenticate = createTransportAuthenticate();
		const ok = await authenticate({ authorization: "Basic dGVzdDpzZWNyZXQ=" });
		assert.strictEqual(ok, false);
	});

	it("accepts every connection when AUTH_API_KEY is unset (dev mode)", async () => {
		delete process.env.AUTH_API_KEY;
		const authenticate = createTransportAuthenticate();
		const ok = await authenticate({});
		assert.strictEqual(ok, true);
	});

	it("reads the key at call time, not at construction", async () => {
		delete process.env.AUTH_API_KEY;
		const authenticate = createTransportAuthenticate();
		process.env.AUTH_API_KEY = "late-key";
		const ok = await authenticate({ authorization: "Bearer late-key" });
		assert.strictEqual(ok, true);
		const bad = await authenticate({ authorization: "Bearer early-key" });
		assert.strictEqual(bad, false);
	});
});
