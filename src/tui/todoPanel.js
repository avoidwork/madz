import React, { useMemo } from "react";
import { Box, Text, useInput, useWindowSize } from "ink";
import { sanitizeLine } from "./sanitize.js";
import { deriveTodoStatus, summarizeTodos } from "./todoStore.js";

/** Status glyphs and colors per derived todo status. */
const STATUS_STYLE = Object.freeze({
	completed: { glyph: "✔", color: "green" },
	in_progress: { glyph: "▶", color: "cyan" },
	pending: { glyph: "○", color: "gray" },
});

/**
 * Todo panel — renders the agent's todo list as a real-time progress
 * dashboard.
 *
 * The store (folded from `todo` tool stream events by `todoStore.js`) carries
 * the todo list and the most recently touched key. Each item renders with a
 * status indicator (completed / in-progress / pending), its key, sanitized
 * content, and priority. An aggregate summary line shows completed/total and
 * the completion percentage.
 *
 * Long lists stay usable: `c` toggles hiding completed items, and arrow/page
 * keys scroll the list within the viewport. Escape returns to the conversation
 * view, consistent with the other panels.
 *
 * Props:
 *   todoStore    - The todo store `{ todos, lastTouchedKey }` (from todoStore.js).
 *   activeView   - The current active view name (from PANELS).
 *   onViewChange - Callback to switch back to conversation view.
 */
export const TodoPanel = function TodoPanel({
	todoStore = { todos: [], lastTouchedKey: null },
	activeView,
	onViewChange,
}) {
	const isActive = activeView === "todos";
	const { rows } = useWindowSize();
	const [collapsed, setCollapsed] = React.useState(false);
	const [scrollOffset, setScrollOffset] = React.useState(0);

	const summary = useMemo(() => summarizeTodos(todoStore), [todoStore]);

	// Items visible after the completed-collapse filter.
	const visibleTodos = useMemo(() => {
		if (!collapsed) return todoStore.todos;
		return todoStore.todos.filter((t) => t.completed !== true);
	}, [todoStore.todos, collapsed]);

	// Scroll window: keep the offset within the visible list.
	const viewportHeight = Math.max(1, rows - 3);
	const windowed = useMemo(() => {
		const maxOffset = Math.max(0, visibleTodos.length - viewportHeight);
		const offset = Math.min(scrollOffset, maxOffset);
		return visibleTodos.slice(offset, offset + viewportHeight);
	}, [visibleTodos, scrollOffset, viewportHeight]);

	// Escape returns to conversation; `c` toggles completed collapse;
	// arrow/page keys scroll the list.
	useInput(
		(input, key) => {
			if (key.escape) {
				onViewChange?.("conversation");
				return;
			}
			if (input === "c") {
				setCollapsed((prev) => !prev);
				setScrollOffset(0);
				return;
			}
			const maxOffset = Math.max(0, visibleTodos.length - viewportHeight);
			if (key.pageUp) setScrollOffset((prev) => Math.max(0, prev - viewportHeight));
			else if (key.pageDown) setScrollOffset((prev) => Math.min(maxOffset, prev + viewportHeight));
			else if (key.upArrow) setScrollOffset((prev) => Math.max(0, prev - 1));
			else if (key.downArrow) setScrollOffset((prev) => Math.min(maxOffset, prev + 1));
		},
		{ isActive },
	);

	if (!isActive) {
		return React.createElement(Box, null);
	}

	if (todoStore.todos.length === 0) {
		return React.createElement(
			Box,
			{ flexDirection: "column" },
			React.createElement(Text, { bold: true }, "Todos"),
			React.createElement(Text, { color: "gray" }, "No todos yet."),
		);
	}

	return React.createElement(
		Box,
		{ flexDirection: "column" },
		React.createElement(
			Text,
			{ bold: true },
			`Todos  ${summary.completed}/${summary.total} (${summary.percent}%)`,
		),
		...windowed.map((todo) => {
			const status = deriveTodoStatus(todo, todoStore);
			const style = STATUS_STYLE[status];
			return React.createElement(
				Box,
				{ key: todo.key },
				React.createElement(Text, { color: style.color }, `${style.glyph} `),
				React.createElement(Text, { dimColor: status === "completed" }, todo.key),
				React.createElement(
					Text,
					{ dimColor: status === "completed" },
					`  ${sanitizeLine(todo.content)}`,
				),
				React.createElement(Text, { color: "gray" }, `  [${todo.priority || "medium"}]`),
			);
		}),
		React.createElement(
			Text,
			{ color: "gray" },
			collapsed ? "c: show completed items" : "c: hide completed items",
		),
	);
};
