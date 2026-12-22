import { describe, it } from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { isCacheable, EXACT_PATHS, PREFIXES } from "../../../src/web/pwaPolicy.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SW_PATH = join(__dirname, "..", "..", "..", "web", "sw.js");

/**
 * Extract the inlined caching policy from the service worker source and
 * evaluate it in isolation. sw.js is a buildless browser script and cannot
 * import the ESM policy module, so this test proves the two stay in sync.
 * @returns {(method: string, pathname: string) => boolean} The SW's predicate.
 */
function loadSwIsCacheable() {
	const source = readFileSync(SW_PATH, "utf8");
	const consts = source.match(/const (?:EXACT_PATHS|PREFIXES) = [\s\S]*?;\n/g);
	assert.ok(consts && consts.length >= 2, "sw.js must inline EXACT_PATHS and PREFIXES");
	const fn = source.match(/function isCacheable\(method, pathname\) \{[\s\S]*?\n\}/);
	assert.ok(fn, "sw.js must define an isCacheable(method, pathname) predicate");
	// Test-only evaluation of a pure predicate extracted from sw.js source.
	// eslint-disable-next-line no-new-func
	const factory = new Function(`${consts.join("\n")}\n${fn[0]}\nreturn isCacheable;`);
	return factory();
}

const swIsCacheable = loadSwIsCacheable();

/**
 * Paths probed against both policy implementations.
 */
const PROBES = [
	["GET", "/"],
	["GET", "/index.html"],
	["GET", "/manifest.webmanifest"],
	["GET", "/vendor/xterm.mjs"],
	["GET", "/vendor/xterm.css"],
	["GET", "/icons/icon-192.png"],
	["GET", "/ws"],
	["GET", "/api/sessions"],
	["GET", "/secret.txt"],
	["GET", "/vendorship/x"],
	["POST", "/"],
	["POST", "/vendor/xterm.mjs"],
	["PUT", "/icons/icon-512.png"],
	["DELETE", "/index.html"],
	["HEAD", "/manifest.webmanifest"],
];

describe("PWA caching policy (src/web/pwaPolicy.js)", () => {
	it("caches vendor assets, shell HTML, manifest, and icons", () => {
		assert.strictEqual(isCacheable("GET", "/vendor/xterm.mjs"), true);
		assert.strictEqual(isCacheable("GET", "/vendor/xterm.css"), true);
		assert.strictEqual(isCacheable("GET", "/"), true);
		assert.strictEqual(isCacheable("GET", "/index.html"), true);
		assert.strictEqual(isCacheable("GET", "/manifest.webmanifest"), true);
		assert.strictEqual(isCacheable("GET", "/icons/icon-192.png"), true);
	});

	it("never caches the WebSocket endpoint", () => {
		assert.strictEqual(isCacheable("GET", "/ws"), false);
	});

	it("never caches non-GET requests", () => {
		for (const method of ["POST", "PUT", "DELETE", "PATCH", "HEAD"]) {
			assert.strictEqual(isCacheable(method, "/vendor/xterm.mjs"), false);
			assert.strictEqual(isCacheable(method, "/"), false);
		}
	});

	it("never caches paths outside the static allowlist", () => {
		assert.strictEqual(isCacheable("GET", "/api/sessions"), false);
		assert.strictEqual(isCacheable("GET", "/secret.txt"), false);
		assert.strictEqual(isCacheable("GET", "/vendorship/x"), false);
	});

	it("exposes frozen allowlists", () => {
		assert.ok(Object.isFrozen(EXACT_PATHS));
		assert.ok(Object.isFrozen(PREFIXES));
	});
});

describe("service worker policy stays in sync with the ESM module", () => {
	it("sw.js inlined policy matches pwaPolicy.js on every probe", () => {
		for (const [method, pathname] of PROBES) {
			assert.strictEqual(
				swIsCacheable(method, pathname),
				isCacheable(method, pathname),
				`sw.js and pwaPolicy.js disagree on ${method} ${pathname}`,
			);
		}
	});
});
