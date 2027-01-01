import { describe, it } from "node:test";
import assert from "node:assert";
import { createAuthMiddleware, parseApiKeys } from "../../../src/agentProtocol/auth.js";
import { SignJWT } from "jose";

describe("agentProtocol/auth", () => {
	describe("createAuthMiddleware", () => {
		it("passes through when no credentials configured", async () => {
			const auth = createAuthMiddleware({ apiKey: "", apiKeys: "", jwtSecret: "" });
			assert.strictEqual(auth.configured, false);
			const result = await auth.authenticate(undefined);
			assert.strictEqual(result.ok, true);
			assert.strictEqual(result.userId, null);
			assert.strictEqual(result.role, "admin");
		});

		it("rejects missing Authorization header when configured", async () => {
			const auth = createAuthMiddleware({ apiKey: "secret123", apiKeys: "" });
			assert.strictEqual(auth.configured, true);
			const result = await auth.authenticate(undefined);
			assert.strictEqual(result.ok, false);
		});

		it("rejects non-Bearer scheme", async () => {
			const auth = createAuthMiddleware({ apiKey: "secret123", apiKeys: "" });
			const result = await auth.authenticate("Basic dXNlcjpwYXNz");
			assert.strictEqual(result.ok, false);
		});

		it("accepts a valid legacy API key as default admin", async () => {
			const auth = createAuthMiddleware({ apiKey: "my-secret-key", apiKeys: "" });
			const result = await auth.authenticate("Bearer my-secret-key");
			assert.strictEqual(result.ok, true);
			assert.strictEqual(result.userId, "default");
			assert.strictEqual(result.role, "admin");
		});

		it("rejects an invalid API key", async () => {
			const auth = createAuthMiddleware({ apiKey: "my-secret-key", apiKeys: "" });
			const result = await auth.authenticate("Bearer wrong-key");
			assert.strictEqual(result.ok, false);
		});

		it("rejects empty bearer token", async () => {
			const auth = createAuthMiddleware({ apiKey: "key", apiKeys: "" });
			const result = await auth.authenticate("Bearer ");
			assert.strictEqual(result.ok, false);
		});

		it("accepts a valid HS256 JWT and resolves identity from sub", async () => {
			const secret = "jwt-test-secret-key-32chars!!";
			const auth = createAuthMiddleware({ jwtSecret: secret, apiKeys: "" });
			const token = await new SignJWT({ sub: "test" })
				.setProtectedHeader({ alg: "HS256" })
				.setIssuedAt()
				.setExpirationTime("1h")
				.sign(new TextEncoder().encode(secret));
			const result = await auth.authenticate(`Bearer ${token}`);
			assert.strictEqual(result.ok, true);
			assert.strictEqual(result.userId, "test");
			assert.strictEqual(result.role, "member");
		});

		it("resolves JWT identity from user_id when sub is absent", async () => {
			const secret = "jwt-test-secret-key-32chars!!";
			const auth = createAuthMiddleware({ jwtSecret: secret, apiKeys: "" });
			const token = await new SignJWT({ user_id: "alt-user" })
				.setProtectedHeader({ alg: "HS256" })
				.setIssuedAt()
				.setExpirationTime("1h")
				.sign(new TextEncoder().encode(secret));
			const result = await auth.authenticate(`Bearer ${token}`);
			assert.strictEqual(result.ok, true);
			assert.strictEqual(result.userId, "alt-user");
		});

		it("resolves JWT role from the role claim", async () => {
			const secret = "jwt-test-secret-key-32chars!!";
			const auth = createAuthMiddleware({ jwtSecret: secret, apiKeys: "" });
			const token = await new SignJWT({ sub: "test", role: "viewer" })
				.setProtectedHeader({ alg: "HS256" })
				.setIssuedAt()
				.setExpirationTime("1h")
				.sign(new TextEncoder().encode(secret));
			const result = await auth.authenticate(`Bearer ${token}`);
			assert.strictEqual(result.ok, true);
			assert.strictEqual(result.role, "viewer");
		});

		it("rejects a JWT with an unknown role claim", async () => {
			const secret = "jwt-test-secret-key-32chars!!";
			const auth = createAuthMiddleware({ jwtSecret: secret, apiKeys: "" });
			const token = await new SignJWT({ sub: "test", role: "superuser" })
				.setProtectedHeader({ alg: "HS256" })
				.setIssuedAt()
				.setExpirationTime("1h")
				.sign(new TextEncoder().encode(secret));
			const result = await auth.authenticate(`Bearer ${token}`);
			assert.strictEqual(result.ok, false);
		});

		it("rejects a valid JWT with no identity claim", async () => {
			const secret = "jwt-test-secret-key-32chars!!";
			const auth = createAuthMiddleware({ jwtSecret: secret, apiKeys: "" });
			const token = await new SignJWT({ data: "no-identity" })
				.setProtectedHeader({ alg: "HS256" })
				.setIssuedAt()
				.setExpirationTime("1h")
				.sign(new TextEncoder().encode(secret));
			const result = await auth.authenticate(`Bearer ${token}`);
			assert.strictEqual(result.ok, false);
		});

		it("rejects an expired JWT", async () => {
			const secret = "jwt-test-secret-key-32chars!!";
			const auth = createAuthMiddleware({ jwtSecret: secret, apiKeys: "" });
			const token = await new SignJWT({ sub: "test" })
				.setProtectedHeader({ alg: "HS256" })
				.setIssuedAt()
				.setExpirationTime("-1s")
				.sign(new TextEncoder().encode(secret));
			const result = await auth.authenticate(`Bearer ${token}`);
			assert.strictEqual(result.ok, false);
		});

		it("rejects JWT signed with wrong secret", async () => {
			const auth = createAuthMiddleware({ jwtSecret: "correct-secret-key-32chars!!", apiKeys: "" });
			const token = await new SignJWT({ sub: "test" })
				.setProtectedHeader({ alg: "HS256" })
				.setIssuedAt()
				.setExpirationTime("1h")
				.sign(new TextEncoder().encode("wrong-secret-key-32chars!!!!!!"));
			const result = await auth.authenticate(`Bearer ${token}`);
			assert.strictEqual(result.ok, false);
		});

		it("accepts API key even when JWT is also configured", async () => {
			const auth = createAuthMiddleware({
				apiKey: "api-key-here",
				apiKeys: "",
				jwtSecret: "jwt-secret-here-32chars!!!!",
			});
			const result = await auth.authenticate("Bearer api-key-here");
			assert.strictEqual(result.ok, true);
		});

		it("resolves identity from multi-user API keys", async () => {
			const auth = createAuthMiddleware({
				apiKey: "",
				apiKeys: "alice:alice-secret;bob:bob-secret:admin",
				jwtSecret: "",
			});
			const alice = await auth.authenticate("Bearer alice-secret");
			assert.strictEqual(alice.ok, true);
			assert.strictEqual(alice.userId, "alice");
			assert.strictEqual(alice.role, "member");
			const bob = await auth.authenticate("Bearer bob-secret");
			assert.strictEqual(bob.ok, true);
			assert.strictEqual(bob.userId, "bob");
			assert.strictEqual(bob.role, "admin");
		});

		it("rejects an unknown multi-user API key", async () => {
			const auth = createAuthMiddleware({
				apiKey: "",
				apiKeys: "alice:alice-secret",
				jwtSecret: "",
			});
			const result = await auth.authenticate("Bearer mallory-secret");
			assert.strictEqual(result.ok, false);
		});
	});

	describe("parseApiKeys", () => {
		it("parses userId:secret and userId:secret:role entries", () => {
			const entries = parseApiKeys("alice:a1; bob:b2:admin");
			assert.deepStrictEqual(entries, [
				{ userId: "alice", secret: "a1", role: "member" },
				{ userId: "bob", secret: "b2", role: "admin" },
			]);
		});

		it("skips malformed entries and unknown roles", () => {
			const entries = parseApiKeys("nosecret; :empty; carol:c3:superuser; dave:d4:viewer");
			assert.deepStrictEqual(entries, [{ userId: "dave", secret: "d4", role: "viewer" }]);
		});

		it("returns an empty array for an empty string", () => {
			assert.deepStrictEqual(parseApiKeys(""), []);
		});
	});
});
