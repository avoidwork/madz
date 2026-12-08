import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolveBrowserWSEndpoint, launchBrowser } from "../../../src/tools/web/browseHelpers.js";

const withEnv = async (value, fn) => {
	const previous = process.env.BROWSER_WS_ENDPOINT;
	if (value === undefined) {
		delete process.env.BROWSER_WS_ENDPOINT;
	} else {
		process.env.BROWSER_WS_ENDPOINT = value;
	}
	try {
		return await fn();
	} finally {
		if (previous === undefined) {
			delete process.env.BROWSER_WS_ENDPOINT;
		} else {
			process.env.BROWSER_WS_ENDPOINT = previous;
		}
	}
};

const makePuppeteer = (overrides = {}) => {
	const calls = { launch: [], connect: [] };
	const puppeteer = {
		launch: async (opts) => {
			calls.launch.push(opts);
			return { close: async () => {} };
		},
		connect: async (opts) => {
			calls.connect.push(opts);
			return { close: async () => {} };
		},
	};
	return { puppeteer: { ...puppeteer, ...overrides }, calls };
};

describe("resolveBrowserWSEndpoint", () => {
	it("returns null when the env var is unset", async () => {
		const result = await withEnv(undefined, () => resolveBrowserWSEndpoint());
		assert.strictEqual(result, null);
	});

	it("returns the endpoint when it uses the ws scheme", async () => {
		const endpoint = "ws://127.0.0.1:9222/devtools/browser/abc";
		const result = await withEnv(endpoint, () => resolveBrowserWSEndpoint());
		assert.strictEqual(result, endpoint);
	});

	it("returns the endpoint when it uses the wss scheme", async () => {
		const endpoint = "wss://browser.test/devtools/browser/abc";
		const result = await withEnv(endpoint, () => resolveBrowserWSEndpoint());
		assert.strictEqual(result, endpoint);
	});

	it("throws for a value that is not a valid URL", () => {
		process.env.BROWSER_WS_ENDPOINT = "not a url";
		try {
			assert.throws(() => resolveBrowserWSEndpoint(), /BROWSER_WS_ENDPOINT is not a valid URL/);
		} finally {
			delete process.env.BROWSER_WS_ENDPOINT;
		}
	});

	it("throws for a value with a non-WebSocket scheme", () => {
		process.env.BROWSER_WS_ENDPOINT = "http://127.0.0.1:9222";
		try {
			assert.throws(
				() => resolveBrowserWSEndpoint(),
				/BROWSER_WS_ENDPOINT must use the ws:\/\/ or wss:\/\/ scheme/,
			);
		} finally {
			delete process.env.BROWSER_WS_ENDPOINT;
		}
	});
});

describe("launchBrowser - remote connect mode", () => {
	it("connects to the remote browser when the endpoint is set", async () => {
		const { puppeteer, calls } = makePuppeteer();
		const browser = await withEnv("ws://127.0.0.1:9222/devtools/browser/abc", () =>
			launchBrowser({ puppeteer, timeout: 5000 }),
		);
		assert.strictEqual(calls.connect.length, 1);
		assert.strictEqual(
			calls.connect[0].browserWSEndpoint,
			"ws://127.0.0.1:9222/devtools/browser/abc",
		);
		assert.strictEqual(calls.connect[0].timeout, 5000);
		assert.strictEqual(calls.launch.length, 0);
		assert.strictEqual(typeof browser.close, "function");
	});

	it("launches the local browser when the endpoint is unset", async () => {
		const { puppeteer, calls } = makePuppeteer();
		await withEnv(undefined, () => launchBrowser({ puppeteer }));
		assert.strictEqual(calls.launch.length, 1);
		assert.strictEqual(calls.connect.length, 0);
	});

	it("throws a clear error when the endpoint is malformed", async () => {
		const { puppeteer, calls } = makePuppeteer();
		await assert.rejects(
			withEnv("http://127.0.0.1:9222", () => launchBrowser({ puppeteer })),
			/BROWSER_WS_ENDPOINT must use the ws:\/\/ or wss:\/\/ scheme/,
		);
		assert.strictEqual(calls.connect.length, 0);
		assert.strictEqual(calls.launch.length, 0);
	});

	it("throws a clear error naming the env var when the endpoint is unreachable", async () => {
		const { puppeteer } = makePuppeteer({
			connect: async () => {
				throw new Error("connect ECONNREFUSED 127.0.0.1:9222");
			},
		});
		await assert.rejects(
			withEnv("ws://127.0.0.1:9222/devtools/browser/abc", () => launchBrowser({ puppeteer })),
			(err) => {
				assert.match(err.message, /Failed to connect to BROWSER_WS_ENDPOINT/);
				assert.match(err.message, /connect ECONNREFUSED/);
				assert.match(err.message, /socat forwarder or SSH tunnel/);
				return true;
			},
		);
	});
});
