import { describe, it } from "node:test";
import assert from "node:assert";
import { createAuthMiddleware } from "../../../src/agentProtocol/auth.js";
import { SignJWT } from "jose";

describe("agentProtocol/auth", () => {
	describe("createAuthMiddleware", () => {
		it("passes through when no credentials configured", async () => {
			const auth = createAuthMiddleware({ apiKey: "", jwtSecret: "" });
			assert.strictEqual(auth.configured, false);
			const result = await auth.authenticate(undefined);
			assert.strictEqual(result.ok, true);
		});

		it("rejects missing Authorization header when configured", async () => {
			const auth = createAuthMiddleware({ apiKey: "secret123" });
			assert.strictEqual(auth.configured, true);
			const result = await auth.authenticate(undefined);
			assert.strictEqual(result.ok, false);
		});

		it("rejects non-Bearer scheme", async () => {
			const auth = createAuthMiddleware({ apiKey: "secret123" });
			const result = await auth.authenticate("Basic dXNlcjpwYXNz");
			assert.strictEqual(result.ok, false);
		});

		it("accepts a valid API key", async () => {
			const auth = createAuthMiddleware({ apiKey: "my-secret-key" });
			const result = await auth.authenticate("Bearer my-secret-key");
			assert.strictEqual(result.ok, true);
		});

		it("rejects an invalid API key", async () => {
			const auth = createAuthMiddleware({ apiKey: "my-secret-key" });
			const result = await auth.authenticate("Bearer wrong-key");
			assert.strictEqual(result.ok, false);
		});

		it("rejects empty bearer token", async () => {
			const auth = createAuthMiddleware({ apiKey: "key" });
			const result = await auth.authenticate("Bearer ");
			assert.strictEqual(result.ok, false);
		});

		it("accepts a valid HS256 JWT", async () => {
			const secret = "jwt-test-secret-key-32chars!!";
			const auth = createAuthMiddleware({ jwtSecret: secret });
			const token = await new SignJWT({ sub: "test" })
				.setProtectedHeader({ alg: "HS256" })
				.setIssuedAt()
				.setExpirationTime("1h")
				.sign(new TextEncoder().encode(secret));
			const result = await auth.authenticate(`Bearer ${token}`);
			assert.strictEqual(result.ok, true);
		});

		it("rejects an expired JWT", async () => {
			const secret = "jwt-test-secret-key-32chars!!";
			const auth = createAuthMiddleware({ jwtSecret: secret });
			const token = await new SignJWT({ sub: "test" })
				.setProtectedHeader({ alg: "HS256" })
				.setIssuedAt()
				.setExpirationTime("-1s")
				.sign(new TextEncoder().encode(secret));
			const result = await auth.authenticate(`Bearer ${token}`);
			assert.strictEqual(result.ok, false);
		});

		it("rejects JWT signed with wrong secret", async () => {
			const auth = createAuthMiddleware({ jwtSecret: "correct-secret-key-32chars!!" });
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
				jwtSecret: "jwt-secret-here-32chars!!!!",
			});
			const result = await auth.authenticate("Bearer api-key-here");
			assert.strictEqual(result.ok, true);
		});
	});
});
