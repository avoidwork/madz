import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
	getProjection,
	registerProjection,
	getAllProjections,
	mergeConfigProjections,
	defaultRenderer,
	todosRenderer,
	reportsRenderer,
	sandboxRenderer,
	safeStringify,
	formatJson,
	setDenyList,
	isDenied,
} from "../../../src/tui/stateProjections.js";

describe("safeStringify", () => {
	it("serializes primitives", () => {
		assert.equal(safeStringify(42), "42");
		assert.equal(safeStringify("hello"), '"hello"');
		assert.equal(safeStringify(true), "true");
		assert.equal(safeStringify(null), "null");
	});

	it("serializes objects", () => {
		const result = safeStringify({ a: 1, b: "two" });
		assert.ok(result.includes('"a":1'));
		assert.ok(result.includes('"b":"two"'));
	});

	it("handles circular references", () => {
		const obj = { a: 1 };
		obj.self = obj;
		const result = safeStringify(obj);
		assert.ok(result.includes("[Circular]"));
	});

	it("truncates at maxLen", () => {
		const big = { data: "x".repeat(200) };
		const result = safeStringify(big, 50);
		assert.ok(result.length <= 65); // 50 + "\n[...truncated]"
		assert.ok(result.includes("[...truncated]"));
	});
});

describe("formatJson", () => {
	it("returns empty string for null/undefined", () => {
		assert.equal(formatJson(null), "");
		assert.equal(formatJson(undefined), "");
	});

	it("formats objects with indentation", () => {
		const result = formatJson({ a: 1 });
		assert.ok(result.includes("\n"));
		assert.ok(result.includes("  "));
	});

	it("handles circular references via fallback", () => {
		const obj = { a: 1 };
		obj.self = obj;
		const result = formatJson(obj);
		assert.ok(result.length > 0);
	});
});

describe("deny list", () => {
	it("has default denied keys", () => {
		assert.ok(isDenied("credentials"));
		assert.ok(isDenied("secrets"));
		assert.ok(isDenied("apiKey"));
		assert.ok(isDenied("token"));
		assert.ok(isDenied("password"));
	});

	it("does not deny normal keys", () => {
		assert.ok(!isDenied("todos"));
		assert.ok(!isDenied("messages"));
	});

	it("can be extended via setDenyList", () => {
		setDenyList(["mySecret"]);
		assert.ok(isDenied("mySecret"));
		// Reset
		setDenyList([]);
		assert.ok(!isDenied("mySecret"));
	});
});

describe("defaultRenderer", () => {
	it("returns 'No data' for null/undefined", () => {
		assert.deepEqual(defaultRenderer(null), ["No data"]);
		assert.deepEqual(defaultRenderer(undefined), ["No data"]);
	});

	it("renders formatted JSON", () => {
		const lines = defaultRenderer({ foo: "bar" });
		assert.ok(lines.length > 0);
		assert.ok(lines.join("\n").includes("foo"));
	});

	it("redacts denied keys", () => {
		const lines = defaultRenderer({ apiKey: "sk-123", name: "test" });
		const output = lines.join("\n");
		assert.ok(output.includes("[REDACTED]"));
		assert.ok(!output.includes("sk-123"));
		assert.ok(output.includes("test"));
	});

	it("sanitizes control characters", () => {
		const lines = defaultRenderer({ msg: "hello\x1b[31mworld" });
		const output = lines.join("\n");
		assert.ok(!output.includes("\x1b"));
	});
});

describe("todosRenderer", () => {
	it("returns 'No todos' for empty/null", () => {
		assert.deepEqual(todosRenderer(null), ["No todos"]);
		assert.deepEqual(todosRenderer([]), ["No todos"]);
	});

	it("renders checklist items", () => {
		const todos = [
			{ content: "Task A", status: "completed" },
			{ content: "Task B", status: "pending" },
		];
		const lines = todosRenderer(todos);
		assert.equal(lines.length, 2);
		assert.ok(lines[0].includes("✓"));
		assert.ok(lines[0].includes("Task A"));
		assert.ok(lines[1].includes("○"));
		assert.ok(lines[1].includes("Task B"));
	});
});

describe("reportsRenderer", () => {
	it("returns 'No reports' for empty/null", () => {
		assert.deepEqual(reportsRenderer(null), ["No reports"]);
		assert.deepEqual(reportsRenderer([]), ["No reports"]);
	});

	it("renders report entries", () => {
		const reports = [
			{ title: "Daily Report", status: "done", timestamp: "2024-01-01" },
		];
		const lines = reportsRenderer(reports);
		assert.equal(lines.length, 1);
		assert.ok(lines[0].includes("Daily Report"));
		assert.ok(lines[0].includes("done"));
		assert.ok(lines[0].includes("2024-01-01"));
	});
});

describe("sandboxRenderer", () => {
	it("returns 'No sandbox data' for null", () => {
		assert.deepEqual(sandboxRenderer(null), ["No sandbox data"]);
	});

	it("renders status and resources", () => {
		const state = {
			status: "running",
			resources: { cpu: "50%", memory: "256MB" },
		};
		const lines = sandboxRenderer(state);
		assert.ok(lines[0].includes("running"));
		assert.ok(lines.some((l) => l.includes("cpu")));
		assert.ok(lines.some((l) => l.includes("50%")));
	});
});

describe("registry", () => {
	it("getProjection returns built-in entries", () => {
		const todos = getProjection("todos");
		assert.ok(todos);
		assert.equal(todos.label, "Todos");
		assert.ok(todos.builtin);

		const reports = getProjection("reports");
		assert.ok(reports);
		assert.equal(reports.label, "Reports");

		const sandbox = getProjection("sandbox");
		assert.ok(sandbox);
		assert.equal(sandbox.label, "Sandbox");
	});

	it("getProjection returns null for unknown keys", () => {
		assert.equal(getProjection("unknown_key_xyz"), null);
	});

	it("registerProjection adds new entries", () => {
		const result = registerProjection("custom_test", () => ["test"], {
			label: "Custom Test",
		});
		assert.ok(result);
		const entry = getProjection("custom_test");
		assert.ok(entry);
		assert.equal(entry.label, "Custom Test");
		assert.ok(!entry.builtin);
	});

	it("registerProjection cannot override built-ins", () => {
		const result = registerProjection("todos", () => ["hijack"]);
		assert.ok(!result);
		// Original still works
		const lines = getProjection("todos").renderer([{ content: "x" }]);
		assert.ok(lines[0].includes("x"));
	});

	it("getAllProjections returns all entries", () => {
		const all = getAllProjections();
		assert.ok(Array.isArray(all));
		const keys = all.map((p) => p.key);
		assert.ok(keys.includes("todos"));
		assert.ok(keys.includes("reports"));
		assert.ok(keys.includes("sandbox"));
	});
});

describe("mergeConfigProjections", () => {
	it("registers config-driven projections with default renderer", () => {
		const count = mergeConfigProjections([
			{ key: "config_test_1", label: "Config Test 1" },
		]);
		assert.equal(count, 1);
		const entry = getProjection("config_test_1");
		assert.ok(entry);
		assert.equal(entry.label, "Config Test 1");
		assert.ok(!entry.builtin);
	});

	it("skips entries with missing key", () => {
		const count = mergeConfigProjections([
			{ label: "No key" },
			{ key: "", label: "Empty key" },
		]);
		assert.equal(count, 0);
	});

	it("does not override built-ins", () => {
		const count = mergeConfigProjections([{ key: "todos", label: "Hijack" }]);
		assert.equal(count, 0);
		assert.equal(getProjection("todos").label, "Todos");
	});

	it("caps at 10 entries", () => {
		const many = Array.from({ length: 15 }, (_, i) => ({
			key: `cap_test_${i}`,
		}));
		const count = mergeConfigProjections(many);
		assert.equal(count, 10);
	});

	it("returns 0 for non-array input", () => {
		assert.equal(mergeConfigProjections(null), 0);
		assert.equal(mergeConfigProjections("string"), 0);
	});
});