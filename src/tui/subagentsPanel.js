import React, { useMemo, useRef, useCallback, forwardRef, useImperativeHandle } from "react";
import { Box, Text, useInput, useWindowSize } from "ink";
import { MessageBubble, ScrollContext } from "./messageBubble.js";
import { getBoundingClientRect } from "@ink-tools/ink-mouse";
import { VirtualScrollView } from "./scrollView.js";

/**
 * Subagents panel — renders each subagent's reasoning/message segments and
 * tool calls captured during a multi-agent turn.
 *
 * The orchestrator's `callProvider` emits `subagent_*` events carrying a
 * stream namespace (e.g. `["task:<uuid>"]`). `createStreamingHandler` routes
 * those events into a subagent store keyed by namespace. This panel reads that
 * store and renders each subagent as a distinct block, reusing `MessageBubble`
 * to render the reasoning/message segments and a compact tool-call list.
 *
 * The panel virtualizes the subagent list via `VirtualScrollView` and
 * auto-scrolls to the bottom as new subagent output arrives, so the user can
 * track live subagent activity. Manual scroll-up suppresses auto-scroll until
 * the user returns to the bottom.
 *
 * Props:
 *   subagentStore      - Object keyed by namespace string, each value being
 *                        `{ namespace, segments, toolCalls }`.
 *   activeView         - The current active view name (from PANELS).
 *   onViewChange       - Callback to switch back to conversation view.
 *
 *                        Individual blocks can also be clicked open/closed (per-block
 *                        override, reset whenever a global toggle flips).
 *   reasoningCollapsed - Global ctrl+r state (true = reasoning blocks collapsed).
 *   toolCallCollapsed  - Global ctrl+t state (true = tool blocks collapsed).
 */
export const SubagentsPanel = forwardRef(function SubagentsPanel(
	{
		subagentStore = {},
		activeView,
		onViewChange,
		reasoningCollapsed = false,
		toolCallCollapsed = false,
	},
	ref,
) {
	const isActive = activeView === "subagents";
	const { rows } = useWindowSize();
	const scrollRef = useRef(null);
	// Track manual scroll-up: when the user scrolls away from the bottom,
	// suppress auto-scroll until they return to the bottom.
	const isUserScrolledUpRef = useRef(false);

	// VirtualScrollView keys items by `id` (used for the height map and React
	// keys). Map each store entry to an object carrying its namespace as the id.
	const entries = useMemo(() => {
		return Object.values(subagentStore || {}).map((entry) => ({
			id: entry.namespace,
			...entry,
		}));
	}, [subagentStore]);

	// Escape returns to conversation view; arrow/page keys scroll the panel.
	// Line keys scroll by one line; page keys scroll by the viewport height.
	// This mirrors the routeNavKey semantics in selectMode.js.
	useInput(
		(_input, key) => {
			if (key.escape) {
				onViewChange?.("conversation");
				return;
			}
			const route = routeSubagentScrollKey(key, scrollRef.current?.getViewportHeight?.() || 1);
			if (route) {
				scrollRef.current?.scrollBy?.(route.delta);
			}
		},
		{ isActive },
	);

	// Auto-scroll to the bottom when content grows, unless the user has scrolled
	// up to read earlier output.
	const handleContentHeightChange = useCallback((height, previousHeight) => {
		if (!scrollRef.current || height <= previousHeight) return;
		if (isUserScrolledUpRef.current) return;
		scrollRef.current.scrollToBottom?.();
	}, []);

	// Track manual scroll position; resume auto-scroll when the user returns
	// to the bottom.
	const handleScroll = useCallback((offset) => {
		const bottom = scrollRef.current?.getBottomOffset?.() || 0;
		isUserScrolledUpRef.current = offset < bottom;
	}, []);

	// Scroll info for MessageBubble header click hit-testing (scroll-aware bounds).
	const scrollContext = useMemo(
		() => ({
			scrollToBottom: () => scrollRef.current?.scrollToBottom?.(),
			getScrollInfo: () => ({
				offset: scrollRef.current?.getScrollOffset?.() ?? 0,
				viewport: getBoundingClientRect(scrollRef.current?.getViewportNode?.() ?? null),
			}),
		}),
		[],
	);

	// Expose imperative scroll API so the app-level scroll keys (up/down/page)
	// and the ctrl+r/ctrl+t scroll-to-bottom can route to this panel.
	useImperativeHandle(
		ref,
		() => ({
			scrollToBottom: () => scrollRef.current?.scrollToBottom?.(),
			scrollBy: (delta) => scrollRef.current?.scrollBy?.(delta),
			scrollToTop: () => scrollRef.current?.scrollToTop?.(),
			getViewportHeight: () => scrollRef.current?.getViewportHeight?.(),
			getBottomOffset: () => scrollRef.current?.getBottomOffset?.(),
		}),
		[],
	);

	if (!isActive) {
		return React.createElement(Box, null);
	}

	if (entries.length === 0) {
		return React.createElement(
			Box,
			{ flexDirection: "column" },
			React.createElement(Text, { color: "gray" }, "No subagent activity yet."),
		);
	}

	const viewportHeight = Math.max(1, rows - 4);

	return React.createElement(
		Box,
		{ flexDirection: "column" },
		React.createElement(
			ScrollContext.Provider,
			{ value: scrollContext },
			React.createElement(VirtualScrollView, {
				ref: scrollRef,
				items: entries,
				height: viewportHeight,
				overscan: 2,
				estimateHeight: (entry) => estimateSubagentHeight(entry),
				renderItem: (entry) =>
					React.createElement(
						Box,
						{ flexDirection: "column", marginBottom: 1 },
						renderSubagentHeader(entry),
						React.createElement(MessageBubble, {
							role: "assistant",
							content: (entry.segments || []).map((s) => s.content).join(""),
							segments: entry.segments,
							streaming: false,
							assistantName: entry.subagentType || "Subagent",
							// Global ctrl+r / ctrl+t state, shared with the conversation.
							reasoningCollapsed,
							toolCallCollapsed,
						}),
						// Render tool calls that are not already represented as a
						// `tool` segment. A running tool (subagent_tool_start) has a
						// `toolCalls` entry but no segment yet, so it must render here
						// or the bubble shows only an empty header. Completed tool
						// calls are rendered by MessageBubble via their `tool` segment,
						// so they are filtered out to avoid a duplicate.
						renderToolCalls(entry),
					),
				onContentHeightChange: handleContentHeightChange,
				onScroll: handleScroll,
			}),
		),
	);
});

/**
 * Route a navigation key to a scroll delta for the subagents panel.
 * Line keys (up/down arrow) scroll by one line; page keys (PageUp/PageDown)
 * scroll by the viewport height. Returns null for keys that do not scroll.
 * @param {Object} key - Key flags from Ink's useInput
 * @param {number} [viewportHeight=1] - The current viewport height in rows
 * @returns {{delta: number}|null} The signed scroll delta, or null
 */
export function routeSubagentScrollKey(key = {}, viewportHeight = 1) {
	if (key.pageUp) return { delta: -viewportHeight };
	if (key.pageDown) return { delta: viewportHeight };
	if (key.upArrow) return { delta: -1 };
	if (key.downArrow) return { delta: 1 };
	return null;
}

/**
 * Estimate the rendered height of a subagent entry in rows, used by the
 * virtualized scroll view for off-window items. The measured height corrects
 * lazily as items scroll into view.
 * @param {{segments?: Array<{type: string, content: string}>, toolCalls?: Array<Object>}} entry
 * @returns {number} Estimated height in rows.
 */
export function estimateSubagentHeight(entry) {
	// Header row (agent type + status) + optional description row + message
	// content lines + tool-call rows.
	let height = 1;
	if (entry.description) height += 1;
	const text = (entry.segments || []).map((s) => s.content).join("");
	if (text) height += Math.ceil(text.length / 80) || 1;
	// Each tool segment renders as at least one row (header) in MessageBubble.
	height += (entry.segments || []).filter((s) => s.type === "tool").length;
	// Running tool calls (no segment yet) render as a single row here.
	height += getPendingToolCalls(entry).length;
	return Math.max(1, height);
}

/**
 * Get the tool calls that are not already rendered by MessageBubble as a
 * `tool` segment. A running tool (from `subagent_tool_start`) has a
 * `toolCalls` entry but no segment yet, so it must render in the panel's own
 * tool-call list. Completed tool calls are rendered by MessageBubble via their
 * `tool` segment, so they are filtered out to avoid a duplicate.
 * @param {{segments?: Array<{type: string}>, toolCalls?: Array<Object>}} entry
 * @returns {Array<Object>} The tool calls that need a standalone row.
 */
export function getPendingToolCalls(entry) {
	const toolNames = new Set(
		(entry.segments || []).filter((s) => s.type === "tool").map((s) => s.name),
	);
	return (entry.toolCalls || []).filter((call) => !toolNames.has(call.name));
}

/**
 * Render a subagent's tool calls that are not already shown as a `tool`
 * segment. Running tools (no segment yet) render as a compact list so the
 * panel shows live activity instead of an empty bubble.
 * @param {{segments?: Array<{type: string}>, toolCalls?: Array<Object>}} entry
 * @returns {React.ReactElement|null} The rendered tool-call list, or null.
 */
export function renderToolCalls(entry) {
	const pending = getPendingToolCalls(entry);
	if (pending.length === 0) return null;

	return React.createElement(
		Box,
		{ flexDirection: "column", marginTop: 1 },
		...pending.map((call, idx) =>
			React.createElement(
				Text,
				{ key: idx, color: call.status === "error" ? "red" : "gray" },
				`🔧 ${call.name}${call.status === "running" ? " (running)" : ""}`,
			),
		),
	);
}

/**
 * Format an elapsed duration in milliseconds as a human-readable string.
 * @param {number} ms - The elapsed duration in milliseconds.
 * @returns {string} A human-readable duration (e.g. `12s`, `3m 5s`, `1h 2m`).
 */
export function formatElapsedTime(ms) {
	if (!Number.isFinite(ms) || ms < 0) return "";
	const totalSeconds = Math.floor(ms / 1000);
	const hours = Math.floor(totalSeconds / 3600);
	const minutes = Math.floor((totalSeconds % 3600) / 60);
	const seconds = totalSeconds % 60;
	if (hours > 0) return `${hours}h ${minutes}m`;
	if (minutes > 0) return `${minutes}m ${seconds}s`;
	return `${seconds}s`;
}

/**
 * Render the subagent block header: the real agent type, the task description,
 * a live status indicator, and the elapsed time since the subagent started.
 * @param {{subagentType?: string, description?: string, status?: string, startedAt?: number}} entry
 * @returns {React.ReactElement|null} The rendered header, or null when no identity is known.
 */
export function renderSubagentHeader(entry) {
	const type = entry.subagentType || "Subagent";
	const status = entry.status || "running";
	const statusColor = status === "error" ? "red" : status === "done" ? "green" : "yellow";
	const elapsed = entry.startedAt ? formatElapsedTime(Date.now() - entry.startedAt) : "";

	return React.createElement(
		Box,
		{ flexDirection: "column", marginBottom: 1 },
		React.createElement(
			Text,
			{ bold: true },
			`${type} `,
			React.createElement(Text, { color: statusColor }, `[${status}]`),
			elapsed ? React.createElement(Text, { color: "gray" }, ` ${elapsed}`) : null,
		),
		entry.description ? React.createElement(Text, { color: "gray" }, entry.description) : null,
	);
}
