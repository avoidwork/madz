import React, { useState, useEffect, useCallback } from "react";
import { Box, Text, useInput, useWindowSize } from "ink";
import SelectInput from "ink-select-input";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseFrontmatter } from "../memory/reader.js";
import { ActiveItem, ActiveIndicator } from "./selectComponents.js";
import { sanitizeLine } from "./sanitize.js";
import { MarkdownText } from "./markdownText.js";
import { useMarkdownEntries } from "./useMarkdownEntries.js";

/**
 * MemoryPanel — browse canonical user memories from memory/context/.
 * Filters out ephemeral-*.md, reflection.md, clarifications.md.
 * Props:
 *   config    - App config (for memory.contextDir)
 *   onViewChange  - Callback to switch back to conversation view
 *   activeView  - The current active view name (from PANELS)
 */
export function MemoryPanel({ config, onViewChange, activeView }) {
	const isActive = activeView === "memories";
	const [entries, setEntries] = useState([]);
	const [selectedEntry, setSelectedEntry] = useState(null);
	const [detailContent, setDetailContent] = useState(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState(null);
	const { rows, columns } = useWindowSize();
	// Bound the visible list to the terminal height minus the panel's own
	// header rows (title + hint) and the detail viewer. The status bar and
	// input panel are not shown in panel views, so no space is reserved for them.
	const limit = Math.max(1, rows - 6);
	// Two-column split layout when the terminal is wide enough, mirroring the
	// system panel's `wide` gate. On narrow terminals the list and detail
	// viewer stack vertically as before.
	const wide = shouldUseSplitLayout(columns);

	// Async load memory entries
	const contextDir = config?.memory?.contextDir || "memory/context/";
	const cwd = config?.cwd || process.cwd();
	const dir = join(cwd, contextDir);
	const transform = useCallback((file, filepath, st, frontmatter) => {
		// Exclude ephemeral memories
		if (file.startsWith("ephemeral-")) return null;
		// Exclude system files
		if (file === "reflection.md" || file === "clarifications.md") return null;
		return {
			title: sanitizeLine(file.replace(/\.md$/, "").replace(/_/g, " ")),
			fileName: file,
			path: filepath,
			mtime: st.mtime,
			size: st.size,
			frontmatter,
		};
	}, []);
	const {
		entries: loadedEntries,
		loading: entriesLoading,
		error: loadError,
	} = useMarkdownEntries(dir, transform);
	useEffect(() => {
		// Sort by timestamp descending (newest first)
		// Use createdDate → updatedDate → timestamp → mtime
		const sorted = [...loadedEntries].sort((a, b) => {
			const getTs = (e) => {
				const fm = e.frontmatter || {};
				return fm.createdDate || fm.updatedDate || fm.timestamp || e.mtime.toISOString();
			};
			return getTs(b).localeCompare(getTs(a));
		});
		setEntries(sorted);
		setLoading(entriesLoading);
		setError(loadError);
	}, [loadedEntries, entriesLoading, loadError]);

	// Load detail content for a given entry.
	// Accepts either the entry object directly (from the mount effect) or the
	// SelectInput item shape { label, value, key } (from onHighlight/onSelect).
	const loadDetail = useCallback(async (itemOrEntry) => {
		const entry =
			itemOrEntry?.value && typeof itemOrEntry.value === "object" ? itemOrEntry.value : itemOrEntry;
		if (!entry) return;
		setSelectedEntry(entry);
		try {
			const content = await readFile(entry.path, "utf-8");
			const { frontmatter, content: body } = parseFrontmatter(content);
			setDetailContent({ frontmatter, body });
		} catch (err) {
			setDetailContent({ frontmatter: {}, body: `Error reading file: ${err.message}` });
		}
	}, []);

	// Show the first entry's detail once entries load
	useEffect(() => {
		if (entries.length > 0 && !selectedEntry) {
			loadDetail(entries[0]);
		}
	}, [entries, selectedEntry, loadDetail]);

	// Escape returns to conversation view
	useInput(
		(_input, key) => {
			if (key.escape) {
				onViewChange?.("conversation");
			}
		},
		{ isActive },
	);

	if (loading) {
		return React.createElement(
			Box,
			{ flexDirection: "column" },
			React.createElement(Text, { bold: true, color: "white" }, " Memories"),
			React.createElement(Text, { color: "gray" }, " Loading memories..."),
		);
	}

	if (error) {
		return React.createElement(
			Box,
			{ flexDirection: "column" },
			React.createElement(Text, { bold: true, color: "white" }, " Memories"),
			React.createElement(Text, { color: "red" }, ` Error: ${error}`),
		);
	}

	if (entries.length === 0) {
		return React.createElement(
			Box,
			{ flexDirection: "column" },
			React.createElement(Text, { bold: true, color: "white" }, " Memories"),
			React.createElement(Text, { color: "gray" }, " No memory entries."),
		);
	}

	const items = entries.map((entry) => {
		const dateStr = entry.mtime.toLocaleDateString(undefined, {
			month: "short",
			day: "numeric",
		});
		return {
			label: `${dateStr}  ${entry.title}`,
			value: entry,
			key: entry.fileName,
		};
	});

	// The memory list (SelectInput) and the bordered detail viewer. On wide
	// terminals they render side by side (list left, content right); on narrow
	// terminals they stack vertically as before.
	const listElement = React.createElement(SelectInput, {
		items,
		isFocused: isActive,
		limit,
		indicatorComponent: ActiveIndicator,
		itemComponent: ActiveItem,
		onHighlight: loadDetail,
		onSelect: loadDetail,
	});

	const detailElement =
		selectedEntry && detailContent
			? React.createElement(
					Box,
					{
						flexDirection: "column",
						marginY: 1,
						borderStyle: "single",
						borderColor: "gray",
						paddingX: 1,
						paddingY: 1,
					},
					detailContent.frontmatter && Object.keys(detailContent.frontmatter).length > 0
						? React.createElement(
								Box,
								{ flexDirection: "column", marginBottom: 1 },
								...Object.entries(detailContent.frontmatter).map(([k, v]) =>
									React.createElement(
										Text,
										{ key: k, color: "gray" },
										" ",
										String(k),
										": ",
										sanitizeLine(String(v)),
									),
								),
							)
						: null,
					detailContent.body
						? React.createElement(
								Box,
								{ flexDirection: "column" },
								React.createElement(MarkdownText, { content: detailContent.body }),
							)
						: React.createElement(Text, { color: "gray" }, " (empty)"),
				)
			: null;

	return React.createElement(
		Box,
		{ flexDirection: "column", flexGrow: 1 },
		React.createElement(Text, { bold: true, color: "white" }, " Memories"),
		React.createElement(Text, { color: "gray" }, " ↑↓ navigate, Enter view, Escape back"),
		wide
			? React.createElement(
					Box,
					{ flexDirection: "row", gap: 1 },
					React.createElement(Box, { flexGrow: 1 }, listElement),
					React.createElement(Box, { flexGrow: 2 }, detailElement),
				)
			: React.createElement(React.Fragment, null, listElement, detailElement),
	);
}

/**
 * Decide whether the memories panel should use the split layout.
 * Mirrors the system panel's `wide` gate: the split (list left, content
 * right) is used only when the terminal is at least 80 columns wide.
 * @param {number} columns - The terminal width in columns.
 * @returns {boolean} True when the split layout should be used.
 */
export function shouldUseSplitLayout(columns) {
	return columns >= 80;
}
