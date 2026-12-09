/**
 * Tests for the RTE late-injection short-circuit of the Copilot device flow.
 * Under `rteLateInjection`, the RTE decorates the Authorization header on the
 * wire, so the harness must not run the OAuth device flow at startup
 * (`getCopilotAuthPrompt` in index.js) nor register the 401 re-auth handler
 * (the TUI effect in src/tui/app.js).
 * @see {@link index.js}
 * @see {@link src/tui/app.js}
 */

import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";

describe("RTE late injection — Copilot auth short-circuit", () => {
	let configModule;
	let loader;

	beforeEach(async () => {
		configModule = await import("../../../src/config/config.js");
		loader = await import("../../../src/config/loader.js");
		loader._resetConfigCache();
		delete process.env.RTE_LATE_INJECTION;
	});

	afterEach(() => {
		loader._resetConfigCache();
		configModule._setResolvedConfig(null);
		delete process.env.RTE_LATE_INJECTION;
	});

	it("isRteLateInjection is false by default", () => {
		assert.strictEqual(configModule.isRteLateInjection(), false);
	});

	it("isRteLateInjection is true when the resolved config enables it", () => {
		configModule._setResolvedConfig({ rteLateInjection: true });
		assert.strictEqual(configModule.isRteLateInjection(), true);
	});

	it("getCopilotAuthPrompt returns null without touching the device flow", async () => {
		configModule._setResolvedConfig({ rteLateInjection: true });
		const { getCopilotAuthPrompt } = await import("../../../index.js");
		// The guard runs before any provider lookup or device-code request,
		// so this resolves to null even with no config providers present.
		const prompt = await getCopilotAuthPrompt();
		assert.strictEqual(prompt, null);
	});

	it("src/tui/app.js consults isRteLateInjection for the 401 handler", async () => {
		// The TUI effect must import the flag from config.js so the guard is
		// testable and consistent with the provider layer.
		const fs = await import("node:fs/promises");
		const source = await fs.readFile(new URL("../../../src/tui/app.js", import.meta.url), "utf8");
		assert.match(
			source,
			/import \{ isRteLateInjection \} from "\.\.\/config\/config\.js"/,
			"app.js must import isRteLateInjection from config.js",
		);
		assert.match(
			source,
			/if \(isRteLateInjection\(\)\) return;/,
			"the 401 re-auth handler effect must bail under RTE late injection",
		);
	});
});
