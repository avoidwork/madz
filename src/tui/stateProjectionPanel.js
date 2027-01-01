import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { Box, Text, useInput, useWindowSize } from "ink";
import { getAllProjections, getProjection, defaultRenderer } from "./stateProjections.js";
import { sanitizeForTerminal } from "./sanitize.js";

/**
 * StateProjectionPanel — renders agent state channels via pluggable renderers.
 *
 * Displays a selectable list of available projections (built-in + config-driven).
 * Selecting a projection renders its content using the registered renderer.
 * State values are updated in real-time from stream values events.
 *
 * Props:
 *   stateValues    - Object containing the current agent state values.
 *   activeView     - The current active view name (from PANELS).
 *   onViewChange   - Callback to switch back to conversation view.
 */
export function StateProjectionPanel({ stateValues = {}, activeView, onViewChange }) {
	const isActive = activeView === "projections";
	const { rows, columns } = useWindowSize();
	const [selectedIndex, setSelectedIndex] = useState(0);
	const [selectedKey, setSelectedKey] = useState(null);
	const [renderedLines, setRenderedLines] = useState([]);
	const debounceRef = useRef(null);

	const projections = useMemo(() => getAllProjections(), []);
	const wide = columns > 80;

	// Keyboard navigation
	useInput(
		(input, key) => {
			if (!isActive) return;

			if (key.escape) {
				if (selectedKey) {
					setSelectedKey(null);
					setRenderedLines([]);
				} else {
					onViewChange?.("conversation");
				}
				return;
			}

			if (selectedKey) {
				// In detail view — escape goes back to list (handled above)
				return;
			}

			if (key.upArrow || input === "k") {
				setSelectedIndex((prev) => Math.max(0, prev - 1));
			} else if (key.downArrow || input === "j") {
				setSelectedIndex((prev) => Math.min(projections.length - 1, prev + 1));
			} else if (key.return || input === " ") {
				const proj = projections[selectedIndex];
				if (proj) {
					setSelectedKey(proj.key);
				}
			}
		},
		{ isActive },
	);

	// Render the selected projection's content
	const renderProjection = useCallback(
		(key) => {
			const entry = getProjection(key);
			const value = stateValues?.[key];
			const renderer = entry?.renderer || defaultRenderer;
			try {
				const lines = renderer(value);
				return Array.isArray(lines) ? lines : [String(lines || "No data")];
			} catch {
				return ["[Render error]"];
			}
		},
		[stateValues],
	);

	// Debounced update when stateValues change
	useEffect(() => {
		if (!selectedKey || !isActive) return;
		if (debounceRef.current) clearTimeout(debounceRef.current);
		debounceRef.current = setTimeout(() => {
			setRenderedLines(renderProjection(selectedKey));
		}, 33);
		return () => {
			if (debounceRef.current) clearTimeout(debounceRef.current);
		};
	}, [stateValues, selectedKey, isActive, renderProjection]);

	// Reset selection when projections change
	useEffect(() => {
		if (selectedIndex >= projections.length) {
			setSelectedIndex(0);
		}
	}, [projections.length, selectedIndex]);

	if (!isActive) return null;

	const detailHeight = Math.max(1, rows - 4);

	const listItems = projections.map((proj, idx) =>
		React.createElement(
			Text,
			{ key: proj.key, color: idx === selectedIndex ? "green" : undefined },
			`${idx === selectedIndex ? "▸ " : "  "}${sanitizeForTerminal(proj.label)}${proj.builtin ? "" : " *"}`,
		),
	);

	const detailLines = renderedLines
		.slice(0, detailHeight - 4)
		.map((line, i) => React.createElement(Text, { key: i }, line));

	const selectedLabel = projections.find((p) => p.key === selectedKey)?.label || selectedKey;

	return React.createElement(
		Box,
		{ flexDirection: wide ? "row" : "column", height: "100%" },
		// Projection list
		React.createElement(
			Box,
			{
				flexDirection: "column",
				borderStyle: "round",
				borderColor: "cyan",
				width: wide ? "30%" : "100%",
				height: wide ? "100%" : selectedKey ? "30%" : "100%",
				paddingX: 1,
			},
			React.createElement(Text, { bold: true, color: "cyan" }, "State Projections"),
			React.createElement(Box, { flexDirection: "column", marginTop: 1 }, listItems),
			projections.length === 0
				? React.createElement(Text, { dimColor: true }, "No projections available")
				: null,
			React.createElement(
				Box,
				{ marginTop: 1 },
				React.createElement(Text, { dimColor: true }, "↑↓ navigate · Enter select · Esc back"),
			),
		),
		// Detail view
		selectedKey
			? React.createElement(
					Box,
					{
						flexDirection: "column",
						borderStyle: "round",
						borderColor: "green",
						width: wide ? "70%" : "100%",
						height: wide ? "100%" : "70%",
						paddingX: 1,
					},
					React.createElement(
						Text,
						{ bold: true, color: "green" },
						sanitizeForTerminal(selectedLabel),
					),
					React.createElement(
						Box,
						{ flexDirection: "column", marginTop: 1, flexWrap: "wrap" },
						detailLines,
						renderedLines.length === 0
							? React.createElement(Text, { dimColor: true }, "No data")
							: null,
					),
					React.createElement(
						Box,
						{ marginTop: 1 },
						React.createElement(Text, { dimColor: true }, "Esc back to list"),
					),
				)
			: null,
	);
}
