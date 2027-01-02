import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { createServer } from "node:http";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import { createTransportAuthenticate } from "../../../src/engine/transportAuth.js";

const ORIGINAL_KEY = process.env.AUTH_API_KEY;
const ORIGINAL_JWKS_URI = process.env.AUTH_JWKS_URI;
const ORIGINAL_AUDIENCE = process.env.AUTH_AUDIENCE;
const ORIGINAL_ISSUER = process.env.AUTH_ISSUER;

after(() => {
	for (const [name, value] of [
		["AUTH_API_KEY", ORIGINAL_KEY],
		["AUTH_JWKS_URI", ORIGINAL_JWKS_URI],
		["AUTH_AUDIENCE", ORIGINAL_AUDIENCE],
		["AUTH_ISSUER", ORIGINAL_ISSUER],
	]) {
		if (value === undefined) delete process.env[name];
		else process.env[name] = value;
	}
});

/**
 * Start a local HTTP server that serves a JWKS document and return its URL.
 * @param {Object} jwks - The JWKS document to serve
 * @returns {Promise<{url: string, close: () => Promise<void>}>} The server handle
 */
async function serveJwks(jwks) {
	const server = createServer((req, res) => {
		res.setHeader("Content-Type", "application/json");
		res.end(JSON.stringify(jwks));
	});
	await new Promise((resolvePromise) => server.listen(0, "127.0.0.1", resolvePromise));
	const { port } = server.address();
	return {
		url: `http://127.0.0.1:${port}`,
		close: () => new Promise((resolvePromise) => server.close(resolvePromise)),
	};
}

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

	describe("JWT auth mode", () => {
		const audience = "madz-engine";
		const issuer = "https://issuer.example.com";
		let server;
		let privateKey;
		let publicJwk;

		before(async () => {
			const { publicKey, privateKey: priv } = await generateKeyPair("RS256");
			privateKey = priv;
			publicJwk = await exportJWK(publicKey);
			const jwks = { keys: [{ ...publicJwk, kid: "test-key", alg: "RS256", use: "sig" }] };
			server = await serveJwks(jwks);
			process.env.AUTH_JWKS_URI = server.url;
			process.env.AUTH_AUDIENCE = audience;
			process.env.AUTH_ISSUER = issuer;
		});

		after(async () => {
			delete process.env.AUTH_JWKS_URI;
			delete process.env.AUTH_AUDIENCE;
			delete process.env.AUTH_ISSUER;
			await server.close();
		});

		async function signToken({ aud = audience, iss = issuer, key = privateKey } = {}) {
			return new SignJWT({})
				.setProtectedHeader({ alg: "RS256", kid: "test-key" })
				.setIssuer(iss)
				.setAudience(aud)
				.setIssuedAt()
				.setExpirationTime("1h")
				.sign(key);
		}

		it("accepts a valid JWT with matching audience and issuer", async () => {
			const token = await signToken();
			const authenticate = createTransportAuthenticate();
			const ok = await authenticate({ authorization: `Bearer ${token}` });
			assert.strictEqual(ok, true);
		});

		it("refuses a JWT with a mismatched audience", async () => {
			const token = await signToken({ aud: "other-audience" });
			const authenticate = createTransportAuthenticate();
			const ok = await authenticate({ authorization: `Bearer ${token}` });
			assert.strictEqual(ok, false);
		});

		it("refuses a JWT with a mismatched issuer", async () => {
			const token = await signToken({ iss: "https://other.example.com" });
			const authenticate = createTransportAuthenticate();
			const ok = await authenticate({ authorization: `Bearer ${token}` });
			assert.strictEqual(ok, false);
		});

		it("refuses a JWT with an invalid signature", async () => {
			const { privateKey: otherKey } = await generateKeyPair("RS256");
			const token = await signToken({ key: otherKey });
			const authenticate = createTransportAuthenticate();
			const ok = await authenticate({ authorization: `Bearer ${token}` });
			assert.strictEqual(ok, false);
		});

		it("refuses a missing authorization header when JWT auth is configured", async () => {
			const authenticate = createTransportAuthenticate();
			const ok = await authenticate({});
			assert.strictEqual(ok, false);
		});
	});
});
