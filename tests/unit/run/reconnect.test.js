/**
 * Tests for the ReconnectHandler.
 * @see {@link src/run/reconnect.js}
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { ReconnectHandler } from "../../../src/run/reconnect.js";

describe("ReconnectHandler", () => {
  describe("token generation", () => {
    it("generates a token with expiry", () => {
      const handler = new ReconnectHandler({ tokenTtlMs: 5000 });
      const { token, expiresAt } = handler.generateToken("run-1");

      assert.ok(token);
      assert.strictEqual(token.length, 64); // 32 bytes hex
      assert.ok(expiresAt > Date.now());
      assert.ok(expiresAt <= Date.now() + 5000);
    });
  });

  describe("token validation", () => {
    it("validates a fresh token for the correct run", () => {
      const handler = new ReconnectHandler();
      const { token } = handler.generateToken("run-1");

      const result = handler.validateToken(token, "run-1");
      assert.strictEqual(result.valid, true);
    });

    it("rejects a token for a different run", () => {
      const handler = new ReconnectHandler();
      const { token } = handler.generateToken("run-1");

      const result = handler.validateToken(token, "run-2");
      assert.strictEqual(result.valid, false);
      assert.strictEqual(result.reason, "token_scope_mismatch");
    });

    it("rejects an unknown token", () => {
      const handler = new ReconnectHandler();
      const result = handler.validateToken("unknown-token", "run-1");
      assert.strictEqual(result.valid, false);
      assert.strictEqual(result.reason, "token_not_found");
    });

    it("rejects a reused token", () => {
      const handler = new ReconnectHandler();
      const { token } = handler.generateToken("run-1");

      // First use succeeds
      const first = handler.validateToken(token, "run-1");
      assert.strictEqual(first.valid, true);

      // Second use fails
      const second = handler.validateToken(token, "run-1");
      assert.strictEqual(second.valid, false);
      assert.strictEqual(second.reason, "token_already_used");
    });

    it("rejects an expired token", async () => {
      const handler = new ReconnectHandler({ tokenTtlMs: 10 });
      const { token } = handler.generateToken("run-1");

      // Wait for expiry
      await new Promise((r) => setTimeout(r, 20));

      const result = handler.validateToken(token, "run-1");
      assert.strictEqual(result.valid, false);
      assert.strictEqual(result.reason, "token_expired");
    });
  });

  describe("backoff computation", () => {
    it("computes exponential backoff", () => {
      const handler = new ReconnectHandler({ baseDelayMs: 1000 });

      // Attempt 0: 1000 * 2^0 + jitter (0-500) = 1000-1500
      const d0 = handler.computeBackoff(0);
      assert.ok(d0 >= 1000 && d0 <= 1500, `d0=${d0} not in [1000, 1500]`);

      // Attempt 1: 1000 * 2^1 + jitter = 2000-2500
      const d1 = handler.computeBackoff(1);
      assert.ok(d1 >= 2000 && d1 <= 2500, `d1=${d1} not in [2000, 2500]`);

      // Attempt 2: 1000 * 2^2 + jitter = 4000-4500
      const d2 = handler.computeBackoff(2);
      assert.ok(d2 >= 4000 && d2 <= 4500, `d2=${d2} not in [4000, 4500]`);
    });

    it("uses custom base delay", () => {
      const handler = new ReconnectHandler({ baseDelayMs: 500 });
      const d = handler.computeBackoff(0);
      assert.ok(d >= 500 && d <= 750, `d=${d} not in [500, 750]`);
    });

    it("reports max attempts", () => {
      const handler = new ReconnectHandler({ maxAttempts: 3 });
      assert.strictEqual(handler.getMaxAttempts(), 3);
    });

    it("defaults to 5 max attempts", () => {
      const handler = new ReconnectHandler();
      assert.strictEqual(handler.getMaxAttempts(), 5);
    });
  });
});