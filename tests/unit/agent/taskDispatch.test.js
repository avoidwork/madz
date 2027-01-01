import { describe, it } from "node:test";
import assert from "node:assert";
import {
	createTaskDispatcher,
	TaskDispatchError,
} from "../../../src/agent/taskDispatch.js";

function makeRegistry(entries) {
	return new Map(entries.map(([name, def]) => [name, def]));
}

describe("createTaskDispatcher", () => {
	it("dispatches to a valid target", async () => {
		const reg = makeRegistry([
			["target", { name: "target", tools: ["read"] }],
		]);
		const task = createTaskDispatcher({
			registry: reg,
			callerName: "caller",
			callerPermissions: ["read", "write"],
		});
		const result = await task("target", "do something");
		assert.strictEqual(result.dispatched, true);
		assert.strictEqual(result.target, "target");
		assert.strictEqual(result.instruction, "do something");
	});

	it("rejects unknown subagent name", async () => {
		const reg = makeRegistry([]);
		const task = createTaskDispatcher({
			registry: reg,
			callerName: "caller",
		});
		await assert.rejects(() => task("nonexistent", "x"), {
			code: "ETASKDISPATCH",
			message: /not registered/,
		});
	});

	it("rejects self-delegation", async () => {
		const reg = makeRegistry([
			["self", { name: "self", tools: [] }],
		]);
		const task = createTaskDispatcher({
			registry: reg,
			callerName: "self",
		});
		await assert.rejects(() => task("self", "x"), {
			code: "ETASKDISPATCH",
			message: /cannot delegate to itself/,
		});
	});

	it("rejects when depth exceeded", async () => {
		const reg = makeRegistry([
			["target", { name: "target", tools: [] }],
		]);
		const task = createTaskDispatcher({
			registry: reg,
			maxDepth: 2,
			callerName: "caller",
			currentDepth: 2,
		});
		await assert.rejects(() => task("target", "x"), {
			code: "ETASKDISPATCH",
			message: /depth.*exceeded/i,
		});
	});

	it("allows dispatch at depth below maximum", async () => {
		const reg = makeRegistry([
			["target", { name: "target", tools: [] }],
		]);
		const task = createTaskDispatcher({
			registry: reg,
			maxDepth: 3,
			callerName: "caller",
			currentDepth: 2,
		});
		const result = await task("target", "x");
		assert.strictEqual(result.dispatched, true);
		assert.strictEqual(result.depth, 3);
	});

	it("rejects privilege escalation", async () => {
		const reg = makeRegistry([
			["privileged", { name: "privileged", tools: ["admin", "write"] }],
		]);
		const task = createTaskDispatcher({
			registry: reg,
			callerName: "low",
			callerPermissions: ["read"],
		});
		await assert.rejects(() => task("privileged", "x"), {
			code: "ETASKDISPATCH",
			message: /lacks permissions/,
		});
	});

	it("allows dispatch when caller has all target permissions", async () => {
		const reg = makeRegistry([
			["target", { name: "target", tools: ["read"] }],
		]);
		const task = createTaskDispatcher({
			registry: reg,
			callerName: "caller",
			callerPermissions: ["read", "write", "exec"],
		});
		const result = await task("target", "x");
		assert.strictEqual(result.dispatched, true);
	});

	it("rejects empty name", async () => {
		const reg = makeRegistry([]);
		const task = createTaskDispatcher({
			registry: reg,
			callerName: "caller",
		});
		await assert.rejects(() => task("", "x"), {
			code: "ETASKDISPATCH",
			message: /non-empty/,
		});
	});

	it("rejects empty instruction", async () => {
		const reg = makeRegistry([]);
		const task = createTaskDispatcher({
			registry: reg,
			callerName: "caller",
		});
		await assert.rejects(() => task("target", ""), {
			code: "ETASKDISPATCH",
			message: /non-empty/,
		});
	});

	it("invokes target run function when present", async () => {
		let calledWith = null;
		const reg = makeRegistry([
			[
				"runner",
				{
					name: "runner",
					tools: [],
					run: (instruction, opts) => {
						calledWith = { instruction, opts };
						return Promise.resolve({ done: true });
					},
				},
			],
		]);
		const task = createTaskDispatcher({
			registry: reg,
			callerName: "caller",
		});
		const result = await task("runner", "go");
		assert.deepStrictEqual(result, { done: true });
		assert.strictEqual(calledWith.instruction, "go");
		assert.strictEqual(calledWith.opts.depth, 1);
	});
});