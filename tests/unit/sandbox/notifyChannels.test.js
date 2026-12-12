import { describe, it } from "node:test";
import assert from "node:assert";
import { validateNotifyChannels, redactUrl } from "../../../src/sandbox/notifyChannels.js";

describe("redactUrl", () => {
	it("reduces a URL to its origin", () => {
		assert.strictEqual(
			redactUrl("https://api.telegram.org/bot123456:SECRETTOKEN/sendMessage"),
			"https://api.telegram.org",
		);
	});

	it("strips a webhook secret path segment", () => {
		assert.strictEqual(
			redactUrl("https://hooks.slack.test/services/T000/B000/abcdEF"),
			"https://hooks.slack.test",
		);
	});

	it("returns a placeholder for an unparseable URL", () => {
		assert.strictEqual(redactUrl("not a url"), "<invalid url>");
	});

	it("never includes the path in its output", () => {
		const out = redactUrl("https://api.telegram.org/botSECRET/x");
		assert.ok(!out.includes("SECRET"));
	});
});

describe("validateNotifyChannels", () => {
	it("keeps a valid channel", () => {
		const result = validateNotifyChannels({
			channels: { good: { type: "discord", url: "https://discord.test/hook" } },
		});
		assert.deepStrictEqual(Object.keys(result.channels), ["good"]);
		assert.deepStrictEqual(result.rejected, []);
	});

	it("rejects a non-HTTP scheme", () => {
		const result = validateNotifyChannels({
			channels: { bad: { type: "slack", url: "file:///etc/passwd" } },
		});
		assert.deepStrictEqual(result.channels, {});
		assert.deepStrictEqual(result.rejected, ["bad"]);
	});

	it("rejects gopher and dict schemes", () => {
		for (const url of ["gopher://example.test/", "dict://example.test/"]) {
			const result = validateNotifyChannels({ channels: { bad: { type: "slack", url } } });
			assert.deepStrictEqual(result.rejected, ["bad"], `expected ${url} to be rejected`);
		}
	});

	it("disables only the rejected channel", () => {
		const result = validateNotifyChannels({
			channels: {
				good: { type: "discord", url: "https://discord.test/hook" },
				bad: { type: "slack", url: "file:///etc/passwd" },
			},
		});
		assert.deepStrictEqual(Object.keys(result.channels), ["good"]);
		assert.deepStrictEqual(result.rejected, ["bad"]);
	});

	it("does not throw on a missing channels map", () => {
		const result = validateNotifyChannels({});
		assert.deepStrictEqual(result.channels, {});
		assert.deepStrictEqual(result.rejected, []);
	});

	it("does not throw when a channel entry is malformed", () => {
		const result = validateNotifyChannels({ channels: { bad: {} } });
		assert.deepStrictEqual(result.rejected, ["bad"]);
	});

	it("logs a warning without the raw URL", async () => {
		// The logger is a const object whose methods are arrow functions, so
		// mock.method cannot replace them. Swap the property on the object instead.
		const { logger } = await import("../../../src/shared/logger.js");
		const original = logger.warn;
		const calls = [];
		logger.warn = (msg) => calls.push(String(msg));
		try {
			// A `file://` URL is rejected on scheme; the redaction assertion still
			// proves the logged text carries no path or secret.
			validateNotifyChannels({
				channels: {
					tg: { type: "telegram", url: "file:///botSECRETTOKEN/sendMessage" },
				},
			});
			assert.ok(calls.length > 0, "expected a warning to be logged");
			const logged = calls.join("\n");
			assert.ok(!logged.includes("SECRETTOKEN"), "logged output must not contain the token");
			assert.ok(logged.includes("tg"), "logged output should name the channel");
		} finally {
			logger.warn = original;
		}
	});
});
