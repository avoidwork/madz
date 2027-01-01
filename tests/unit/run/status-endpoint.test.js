/**
 * Tests for the GET /runs/:id/status endpoint.
 * @see {@link src/agentProtocol/server.js}
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { createServer } from "node:http";
import { createAgentProtocolHandler } from "../../../src/agentProtocol/server.js";
import { RunManager, RunStatus } from "../../../src/run/manager.js";

describe("GET /runs/:id/status", () => {
	let server;
	let baseUrl;
	let runManager;

	before(async () => {
		runManager = new RunManager();

		const handler = createAgentProtocolHandler({
			config: { auth: {} },
			dispatchProvider: async () => ({ content: "test" }),
			runManager,
		});

		server = createServer(async (req, res) => {
			const handled = await handler(req, res);
			if (!handled) {
				res.writeHead(404, { "Content-Type": "application/json" });
				res.end(JSON.stringify({ detail: "Not found" }));
			}
		});
		await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
		const addr = server.address();
		baseUrl = `http://127.0.0.1:${addr.port}`;
	});

	after(async () => {
		await new Promise((resolve) => server.close(resolve));
	});

	it("returns 404 for unknown run", async () => {
		const res = await fetch(`${baseUrl}/runs/unknown-id/status`);
		assert.strictEqual(res.status, 404);
		const body = await res.json();
		assert.ok(body.detail);
	});

	it("returns run state for a known run", async () => {
		const execute = () => new Promise((r) => setTimeout(r, 50));
		const { runId } = runManager.startRun("thread-test", {}, { execute });

		const res = await fetch(`${baseUrl}/runs/${runId}/status`);
		assert.strictEqual(res.status, 200);

		const body = await res.json();
		assert.strictEqual(body.runId, runId);
		assert.strictEqual(body.threadId, "thread-test");
		assert.ok(body.status);
		assert.ok(body.createdAt);
		assert.ok(body.updatedAt);
		assert.strictEqual(typeof body.eventCount, "number");
		assert.strictEqual(typeof body.lastSeq, "number");
	});

	it("returns completed status after run finishes", async () => {
		const execute = () => Promise.resolve();
		const { runId } = runManager.startRun("thread-done", {}, { execute });
		await new Promise((r) => setTimeout(r, 20));

		const res = await fetch(`${baseUrl}/runs/${runId}/status`);
		assert.strictEqual(res.status, 200);

		const body = await res.json();
		assert.strictEqual(body.status, RunStatus.COMPLETED);
	});
});
