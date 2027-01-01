/**
 * Integration test for the consolidated woodland-based web server (issue #2914).
 *
 * Verifies that the SSH terminal relay server, the AG-UI route family, and the
 * Agent Protocol route family all mount on ONE port with ONE lifecycle: the
 * static frontend, `/agui`, `/agui/stream`, `/agui/health`, and the Agent
 * Protocol routes (`/ok`, `/threads`, `/runs/wait`) are all reachable on the
 * same server instance.
 *
 * @see {@link src/web/sshServer.js}
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { request as httpRequest } from "node:http";
import { createSshWebServer } from "../../src/web/sshServer.js";
import { createAguiContext } from "../../src/web/aguiRoutes.js";
import { createAgentProtocolContext } from "../../src/agentProtocol/routes.js";
import { createThreadRegistry, createStore } from "../../src/agentProtocol/threads.js";
import { woodland } from "woodland";

/**
 * Make an HTTP request to the test server.
 * @param {number} port - Server port.
 * @param {string} method - HTTP method.
 * @param {string} path - Request path.
 * @param {object} [body] - JSON body.
 * @param {object} [headers] - Extra headers.
 * @returns {Promise<{status: number, headers: object, body: string}>}
 */
function request(port, method, path, body, headers = {}) {
	const hasBody = body !== undefined && body !== null;
	return new Promise((resolve, reject) => {
		const opts = {
			hostname: "127.0.0.1",
			port,
			method,
			path,
			headers: { ...headers },
		};
		if (!opts.headers["Content-Type"]) {
			opts.headers["Content-Type"] = "application/json";
		}
		const req = httpRequest(opts, (res) => {
			let data = "";
			res.on("data", (chunk) => (data += chunk));
			res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
		});
		req.on("error", reject);
		if (hasBody) req.write(JSON.stringify(body));
		req.end();
	});
}

describe("web-surface-consolidation", () => {
	let serverInfo;
	let port;

	before(async () => {
		const stubDispatch = async (message, _provider, streamingCallback) => {
			if (streamingCallback) {
				streamingCallback({ type: "message", text: "Hello from agent", id: "m1" });
			}
			return { content: `Echo: ${message}`, interrupted: false };
		};

		// One woodland app for the whole web surface; route families register
		// here, exactly as index.js does in production.
		const app = woodland({
			autoIndex: true,
			origins: ["http://localhost:3000"],
			corsExpose: "Content-Type, Authorization",
		});

		const agui = createAguiContext({
			config: { enabled: true, maxConnections: 5, streamEnabled: true },
			dispatchProvider: stubDispatch,
		});
		app.get("/agui/health", agui.handleHealth);
		app.post("/agui", agui.parseBody, agui.handleAgui);
		app.post("/agui/stream", agui.parseBody, agui.handleStream);

		const agentProtocol = createAgentProtocolContext({
			config: { enabled: true, maxBodySize: 1024 * 1024, maxConcurrentRuns: 5 },
			dispatchProvider: stubDispatch,
			threadStore: {
				registry: createThreadRegistry(),
				store: createStore(),
			},
		});
		app.get("/ok", agentProtocol.handleOk);
		app.post("/threads", agentProtocol.parseBody, agentProtocol.handleCreateThread);
		app.post("/runs/wait", agentProtocol.parseBody, agentProtocol.handleRunWait);

		serverInfo = createSshWebServer({
			config: {
				webRelay: {
					enabled: true,
					allowedOrigins: ["http://localhost:3000"],
					maxSessions: 5,
					agui: { enabled: true },
					agentProtocol: { enabled: true },
				},
			},
			pty: {
				spawn: () => ({
					onData: () => {},
					onExit: () => {},
					write: () => {},
					resize: () => {},
					kill: () => {},
					close: () => {},
				}),
			},
			app,
		});

		await new Promise((r) => serverInfo.server.listen(0, "127.0.0.1", r));
		port = serverInfo.server.address().port;
	});

	after(async () => {
		await serverInfo.close();
	});

	it("serves the static frontend on the same port", async () => {
		const res = await request(port, "GET", "/");
		assert.strictEqual(res.status, 200);
	});

	it("serves AG-UI health on the same port", async () => {
		const res = await request(port, "GET", "/agui/health");
		assert.strictEqual(res.status, 200);
		const body = JSON.parse(res.body);
		assert.strictEqual(body.status, "ok");
	});

	it("streams an AG-UI run on the same port", async () => {
		const res = await request(port, "POST", "/agui", { message: "test" });
		assert.strictEqual(res.status, 200);
		assert.ok(res.headers["content-type"].includes("text/event-stream"));
		const events = res.body
			.split("\n\n")
			.filter((block) => block.startsWith("data: "))
			.map((block) => JSON.parse(block.slice(6)));
		assert.strictEqual(events[0].type, "RUN_STARTED");
		assert.strictEqual(events[events.length - 1].type, "RUN_FINISHED");
	});

	it("streams a LangGraph-protocol run on the same port", async () => {
		const res = await request(port, "POST", "/agui/stream", { message: "test" });
		assert.strictEqual(res.status, 200);
		assert.ok(res.headers["content-type"].includes("text/event-stream"));
		assert.ok(res.body.includes('"type":"metadata"'));
		assert.ok(res.body.includes('"type":"end"'));
	});

	it("serves Agent Protocol liveness on the same port", async () => {
		const res = await request(port, "GET", "/ok");
		assert.strictEqual(res.status, 200);
		const body = JSON.parse(res.body);
		assert.strictEqual(body.status, "ok");
	});

	it("runs an Agent Protocol run on the same port", async () => {
		const threadRes = await request(port, "POST", "/threads", {});
		assert.strictEqual(threadRes.status, 200);
		const thread = JSON.parse(threadRes.body);

		const runRes = await request(port, "POST", "/runs/wait", {
			assistant_id: "agent",
			thread_id: thread.thread_id,
			input: { messages: [{ role: "user", content: "hello" }] },
		});
		assert.strictEqual(runRes.status, 200);
		const run = JSON.parse(runRes.body);
		assert.strictEqual(run.status, "success");
		assert.strictEqual(run.thread_id, thread.thread_id);
	});

	it("does not mount route families when their toggles are disabled", async () => {
		// No route families are registered on the app — the toggles are off, so
		// index.js never builds their contexts.
		const bareApp = woodland({
			autoIndex: true,
			origins: ["http://localhost:3000"],
			corsExpose: "Content-Type, Authorization",
		});
		const bare = createSshWebServer({
			config: {
				webRelay: {
					enabled: true,
					allowedOrigins: ["http://localhost:3000"],
					maxSessions: 5,
					agui: { enabled: false },
					agentProtocol: { enabled: false },
				},
			},
			app: bareApp,
			pty: {
				spawn: () => ({
					onData: () => {},
					onExit: () => {},
					write: () => {},
					resize: () => {},
					kill: () => {},
					close: () => {},
				}),
			},
		});
		await new Promise((r) => bare.server.listen(0, "127.0.0.1", r));
		const barePort = bare.server.address().port;
		try {
			const aguiRes = await request(barePort, "GET", "/agui/health");
			assert.strictEqual(aguiRes.status, 404);
			const apRes = await request(barePort, "GET", "/ok");
			assert.strictEqual(apRes.status, 404);
		} finally {
			await bare.close();
		}
	});
});
