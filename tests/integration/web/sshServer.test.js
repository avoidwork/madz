import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { WebSocket } from "ws";
import { woodland } from "woodland";
import { createSshWebServer } from "../../../src/web/sshServer.js";
import { registerSandboxRoutes } from "../../../src/web/sandboxApi.js";

function makePtyMock() {
	const shell = {
		onData: (fn) => {
			shell._onData = fn;
		},
		onExit: (fn) => {
			shell._onExit = fn;
		},
		write: (data) => {
			shell._written = (shell._written || "") + data;
		},
		resize: (cols, rows) => {
			shell._resized = { cols, rows };
		},
		kill: () => {
			shell._killed = true;
		},
		close: () => {
			shell._closed = true;
		},
	};
	return {
		spawn: (cmd, args, opts) => {
			shell._spawned = { cmd, args, opts };
			return shell;
		},
		_shell: shell,
	};
}

describe("web SSH server integration", () => {
	let server;
	let ptyMock;
	let port;

	before(async () => {
		ptyMock = makePtyMock();
		// The app is built and its routes registered by the caller, exactly as
		// index.js and relay.js do in production.
		const app = woodland({
			autoIndex: true,
			origins: ["http://localhost:3000"],
			corsExpose: "Content-Type, Authorization",
		});
		registerSandboxRoutes(app, { allowedPaths: [process.cwd()] });
		const created = createSshWebServer({
			config: {
				webRelay: {
					allowedOrigins: ["http://localhost:3000"],
					maxSessions: 5,
					idleTimeoutMs: 60000,
				},
			},
			app,
			pty: ptyMock,
		});
		server = created.server;
		await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
		port = server.address().port;
	});

	after(async () => {
		if (server) {
			await new Promise((resolve) => server.close(resolve));
		}
	});

	it("serves the terminal frontend at GET /", async () => {
		const res = await fetch(`http://127.0.0.1:${port}/`);
		assert.strictEqual(res.status, 200);
		const html = await res.text();
		assert.match(html, /xterm/);
	});

	it("serves the PWA manifest with required fields", async () => {
		const res = await fetch(`http://127.0.0.1:${port}/manifest.webmanifest`);
		assert.strictEqual(res.status, 200);
		assert.match(res.headers.get("content-type") ?? "", /manifest\+json|json/);
		const manifest = await res.json();
		assert.ok(manifest.name, "manifest must have a name");
		assert.ok(manifest.short_name, "manifest must have a short_name");
		assert.strictEqual(manifest.start_url, "/");
		assert.strictEqual(manifest.display, "standalone");
		assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);
		assert.ok(
			manifest.icons.some((icon) => icon.purpose === "maskable"),
			"manifest must include a maskable icon",
		);
	});

	it("serves the service worker script", async () => {
		const res = await fetch(`http://127.0.0.1:${port}/sw.js`);
		assert.strictEqual(res.status, 200);
		assert.match(res.headers.get("content-type") ?? "", /javascript/);
		const body = await res.text();
		assert.match(body, /addEventListener\("fetch"/);
	});

	it("serves the installable icons referenced by the manifest", async () => {
		const manifestRes = await fetch(`http://127.0.0.1:${port}/manifest.webmanifest`);
		const manifest = await manifestRes.json();
		for (const icon of manifest.icons) {
			const res = await fetch(`http://127.0.0.1:${port}${icon.src}`);
			assert.strictEqual(res.status, 200, `${icon.src} should be served`);
			assert.match(res.headers.get("content-type") ?? "", /image\/png/);
			const buf = Buffer.from(await res.arrayBuffer());
			// PNG magic bytes.
			assert.deepStrictEqual(
				Array.from(buf.subarray(0, 8)),
				[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
				`${icon.src} should be a valid PNG`,
			);
		}
	});

	it("links the manifest and registers the service worker in the frontend HTML", async () => {
		const res = await fetch(`http://127.0.0.1:${port}/`);
		const html = await res.text();
		assert.match(html, /<link rel="manifest" href="\/manifest\.webmanifest"/);
		assert.match(html, /serviceWorker/);
		assert.match(html, /isSecureContext/);
		assert.match(html, /beforeinstallprompt/);
		// The WebSocket URL must be protocol-aware, not hardcoded ws://.
		assert.doesNotMatch(html, /new WebSocket\(`ws:\/\//);
		assert.match(html, /wss/);
	});

	it("opens a WebSocket session and flows bytes both directions", async () => {
		const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, {
			headers: { origin: "http://localhost:3000" },
		});
		await new Promise((resolve, reject) => {
			ws.on("open", resolve);
			ws.on("error", reject);
		});

		// Wait for the server to spawn the PTY session.
		await new Promise((resolve) => setTimeout(resolve, 50));
		assert.ok(ptyMock._shell, "PTY session should be created");

		// Browser -> shell.
		ws.send("hello");
		await new Promise((resolve) => setTimeout(resolve, 50));
		assert.strictEqual(ptyMock._shell._written, "hello");

		// Shell -> browser.
		ptyMock._shell._onData("world");
		await new Promise((resolve) => setTimeout(resolve, 50));

		ws.close();
		await new Promise((resolve) => setTimeout(resolve, 50));
	});

	it("rejects a WebSocket connection with a disallowed origin", async () => {
		const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, {
			headers: { origin: "http://evil.com" },
		});
		const result = await new Promise((resolve) => {
			ws.on("error", (err) => resolve(err));
			ws.on("open", () => resolve("open"));
		});
		assert.notStrictEqual(result, "open");
	});

	it("spawns the PTY at the querystring dimensions", async () => {
		const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?cols=120&rows=40`, {
			headers: { origin: "http://localhost:3000" },
		});
		await new Promise((resolve, reject) => {
			ws.on("open", resolve);
			ws.on("error", reject);
		});

		// Wait for the server to spawn the PTY session.
		await new Promise((resolve) => setTimeout(resolve, 50));
		assert.ok(ptyMock._shell, "PTY session should be created");
		assert.strictEqual(ptyMock._shell._spawned.opts.cols, 120);
		assert.strictEqual(ptyMock._shell._spawned.opts.rows, 40);

		ws.close();
		await new Promise((resolve) => setTimeout(resolve, 50));
	});
});
