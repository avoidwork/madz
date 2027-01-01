import { describe, it } from "node:test";
import assert from "node:assert";
import React from "react";
import { renderToString } from "ink";
import { TodoPanel } from "../../../src/tui/todoPanel.js";

/** Render the panel with the given store and active view. */
function renderPanel(todoStore, activeView = "todos") {
	return renderToString(
		React.createElement(TodoPanel, {
			todoStore,
			activeView,
			onViewChange: () => {},
		}),
	);
}

describe("TodoPanel — empty state", () => {
	it("renders an empty state message when there are no todos", () => {
		const output = renderPanel({ todos: [], lastTouchedKey: null });
		assert.ok(output.includes("No todos yet."));
	});

	it("renders nothing when the panel is not the active view", () => {
		const output = renderPanel(
			{ todos: [{ key: "a", content: "x", completed: false }], lastTouchedKey: null },
			"conversation",
		);
		assert.ok(!output.includes("x"));
	});
});

describe("TodoPanel — status rendering", () => {
	it("renders each todo with its key, content, and priority", () => {
		const output = renderPanel({
			todos: [
				{ key: "alpha", content: "first task", completed: false, priority: "high" },
				{ key: "beta", content: "second task", completed: true, priority: "medium" },
			],
			lastTouchedKey: "alpha",
		});
		assert.ok(output.includes("alpha"));
		assert.ok(output.includes("first task"));
		assert.ok(output.includes("beta"));
		assert.ok(output.includes("second task"));
		assert.ok(output.includes("[high]"));
		assert.ok(output.includes("[medium]"));
	});

	it("renders distinct glyphs for completed, in-progress, and pending items", () => {
		const output = renderPanel({
			todos: [
				{ key: "done", content: "finished", completed: true },
				{ key: "active", content: "working", completed: false },
				{ key: "later", content: "queued", completed: false },
			],
			lastTouchedKey: "active",
		});
		// completed ✔, in-progress ▶, pending ○
		assert.ok(output.includes("✔"));
		assert.ok(output.includes("▶"));
		assert.ok(output.includes("○"));
	});
});

describe("TodoPanel — aggregate summary", () => {
	it("shows completed/total and percent", () => {
		const output = renderPanel({
			todos: [
				{ key: "a", content: "x", completed: true },
				{ key: "b", content: "y", completed: false },
				{ key: "c", content: "z", completed: false },
			],
			lastTouchedKey: null,
		});
		assert.ok(output.includes("1/3"));
		assert.ok(output.includes("33%"));
	});

	it("shows 100% when all todos are completed", () => {
		const output = renderPanel({
			todos: [
				{ key: "a", content: "x", completed: true },
				{ key: "b", content: "y", completed: true },
			],
			lastTouchedKey: null,
		});
		assert.ok(output.includes("2/2"));
		assert.ok(output.includes("100%"));
	});
});

describe("TodoPanel — sanitization", () => {
	it("strips ANSI escape and control characters from todo content", () => {
		// eslint-disable-next-line no-control-regex
		const malicious = "evil\u001b[31mred\u001b[0m\u0007bell";
		const output = renderPanel({
			todos: [{ key: "a", content: malicious, completed: false }],
			lastTouchedKey: null,
		});
		assert.ok(!output.includes("\u001b"));
		assert.ok(!output.includes("\u0007"));
		// The visible text survives.
		assert.ok(output.includes("evil"));
		assert.ok(output.includes("red"));
	});
});

describe("TodoPanel — long lists", () => {
	it("renders a 25-item list without crashing and shows the summary", () => {
		const todos = Array.from({ length: 25 }, (_, i) => ({
			key: `task-${i}`,
			content: `task number ${i}`,
			completed: i < 5,
			priority: "medium",
		}));
		const output = renderPanel({ todos, lastTouchedKey: null });
		assert.ok(output.includes("5/25"));
		assert.ok(output.includes("20%"));
		// The first item is within the initial viewport.
		assert.ok(output.includes("task-0"));
	});
});
