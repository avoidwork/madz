import { describe, it } from "node:test";
import assert from "node:assert";
import {
	computeProgress,
	renderTodoItem,
	renderTodoList,
} from "../../../src/tui/todoRenderer.js";
import { TuiSchema } from "../../../src/config/schemas/tui.js";

describe("computeProgress", () => {
	it("returns zeros for an empty list", () => {
		assert.deepStrictEqual(computeProgress([]), {
			complete: 0,
			total: 0,
			percent: 0,
		});
	});

	it("returns zeros for null/undefined", () => {
		assert.deepStrictEqual(computeProgress(null), {
			complete: 0,
			total: 0,
			percent: 0,
		});
	});

	it("computes 100% when all complete", () => {
		const todos = [
			{ status: "completed" },
			{ status: "completed" },
		];
		assert.deepStrictEqual(computeProgress(todos), {
			complete: 2,
			total: 2,
			percent: 100,
		});
	});

	it("computes partial progress", () => {
		const todos = [
			{ status: "completed" },
			{ status: "completed" },
			{ status: "in-progress" },
			{ status: "pending" },
			{ status: "pending" },
		];
		assert.deepStrictEqual(computeProgress(todos), {
			complete: 2,
			total: 5,
			percent: 40,
		});
	});

	it("computes 0% when none complete", () => {
		const todos = [{ status: "pending" }, { status: "in-progress" }];
		assert.deepStrictEqual(computeProgress(todos), {
			complete: 0,
			total: 2,
			percent: 0,
		});
	});
});

describe("renderTodoItem", () => {
	it("renders a pending item with circle indicator", () => {
		const result = renderTodoItem({ content: "Fix bug", status: "pending" });
		assert.strictEqual(result, "○ Fix bug");
	});

	it("renders an in-progress item with half indicator", () => {
		const result = renderTodoItem({ content: "Write tests", status: "in-progress" });
		assert.strictEqual(result, "◐ Write tests");
	});

	it("renders a completed item with filled indicator", () => {
		const result = renderTodoItem({ content: "Done", status: "completed" });
		assert.strictEqual(result, "● Done");
	});

	it("falls back to key when content is missing", () => {
		const result = renderTodoItem({ key: "my_key", status: "pending" });
		assert.strictEqual(result, "○ my_key");
	});

	it("renders (untitled) when both content and key are missing", () => {
		const result = renderTodoItem({ status: "pending" });
		assert.strictEqual(result, "○ (untitled)");
	});

	it("uses pending indicator for unknown status", () => {
		const result = renderTodoItem({ content: "x", status: "unknown" });
		assert.strictEqual(result, "○ x");
	});
});

describe("renderTodoList", () => {
	it("returns empty array for empty list", () => {
		assert.deepStrictEqual(renderTodoList([], 10), []);
	});

	it("renders all items when under the limit", () => {
		const todos = [
			{ content: "a", status: "pending" },
			{ content: "b", status: "completed" },
		];
		const result = renderTodoList(todos, 10);
		assert.strictEqual(result.length, 2);
	});

	it("truncates with overflow indicator", () => {
		const todos = Array.from({ length: 20 }, (_, i) => ({
			content: `item ${i}`,
			status: "pending",
		}));
		const result = renderTodoList(todos, 5);
		assert.strictEqual(result.length, 6); // 5 items + overflow line
		assert.ok(result[5].includes("15 more"));
	});

	it("renders all when maxRows is 0 (no limit)", () => {
		const todos = Array.from({ length: 50 }, (_, i) => ({
			content: `item ${i}`,
			status: "pending",
		}));
		const result = renderTodoList(todos, 0);
		assert.strictEqual(result.length, 50);
	});
});

describe("TuiSchema todoDashboard", () => {
	it("defaults todoDashboard to true", () => {
		const result = TuiSchema.parse({});
		assert.strictEqual(result.todoDashboard, true);
	});

	it("accepts todoDashboard false", () => {
		const result = TuiSchema.parse({ todoDashboard: false });
		assert.strictEqual(result.todoDashboard, false);
	});
});