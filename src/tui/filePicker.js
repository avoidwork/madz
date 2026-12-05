import React, { useState, useEffect, useMemo, useRef } from "react";
import { Box, Text, useInput } from "ink";
import fg from "fast-glob";
import { stat } from "node:fs/promises";

/** Maximum number of visible options in the picker list. */
export const MAX_VISIBLE = 3;

/** Debounce interval (ms) for the initial glob. */
export const GLOB_DEBOUNCE_MS = 250;

/** Directories excluded from the file glob. */
const EXCLUDED_DIRS = [
	"**/node_modules/**",
	"**/.git/**",
	"**/dist/**",
	"**/build/**",
	"**/coverage/**",
	"**/.next/**",
];
/** Upper bound on cached file paths so huge repos stay responsive. */
const MAX_FILES = 20000;

/**
 * Derive the autocomplete filter from the token at the cursor.
 * A token is bounded by whitespace. The token must start with `@`, be at a
 * word boundary (start of input or preceded by a space), and be followed by
 * word characters (`\w`) for the picker to be active. The word being processed
 * is the one to the left of the cursor, with no space between it and the
 * cursor. Returns { filter, tokenStart, tokenEnd, active }.
 * @param {string} value - The full input text
 * @param {number} cursor - The cursor position
 * @returns {{filter: string, tokenStart: number, tokenEnd: number, active: boolean}}
 */
export function deriveFilter(value, cursor) {
	const pos = Math.max(0, Math.min(cursor, value.length));

	// Determine the word to the left of the cursor: walk left until whitespace
	// or the start of the input. The cursor is at the end of this word.
	let wordStart = pos;
	while (wordStart > 0 && !/\s/.test(value[wordStart - 1])) {
		wordStart--;
	}

	// The word must start with `@`.
	if (value[wordStart] !== "@") {
		return { filter: "", tokenStart: 0, tokenEnd: 0, active: false };
	}

	// Word boundary required: the `@` must be at the start of the input or be
	// preceded by a space.
	if (wordStart > 0 && value[wordStart - 1] !== " ") {
		return { filter: "", tokenStart: 0, tokenEnd: 0, active: false };
	}

	// The `@` must be followed by a non-whitespace character. This rejects
	// bare `@` and `@` followed by a space, while allowing filenames that
	// start with a hyphen (e.g. `@-config.js`) or any other non-space char.
	const token = value.slice(wordStart, pos);
	if (!/^@[^\s]/.test(token)) {
		return { filter: "", tokenStart: 0, tokenEnd: 0, active: false };
	}

	// Determine the token end: walk forward from the `@`. Whitespace ends the token.
	let end = wordStart + 1;
	while (end < value.length) {
		if (/\s/.test(value[end])) {
			break;
		}
		end++;
	}

	const filter = value.slice(wordStart + 1, pos);

	return { filter, tokenStart: wordStart, tokenEnd: end, active: true };
}

/**
 * Determine whether the file picker should be open for the given input text.
 * Mirrors `deriveFilter`'s word-boundary logic so the open/close gate and the
 * picker's active state agree. The cursor is assumed to be at the end of the
 * input (the position when typing), which is where the picker trigger is
 * evaluated. Returns `true` only when a valid `@` trigger token exists.
 * @param {string} value - The full input text
 * @returns {boolean} Whether the picker should be open
 */
export function shouldOpenPicker(value) {
	return deriveFilter(value, value.length).active;
}

/**
 * Replace the `@` token in the input with the selected path.
 * Appends a trailing space so the `@` token is no longer a trigger and the
 * picker does not immediately re-open — mirroring the command picker's
 * `replaceCommandToken`. The tokenStart points at the `@`.
 * @param {string} value - The full input text
 * @param {number} tokenStart - Start index of the token
 * @param {number} tokenEnd - End index of the token
 * @param {string} path - The selected file path
 * @returns {string} The updated input text
 */
export function replaceToken(value, tokenStart, tokenEnd, path) {
	return value.slice(0, tokenStart) + path + " " + value.slice(tokenEnd);
}

/**
 * Sort file paths by length (shortest first), then by locale collation as a
 * tiebreaker so the list is human-friendly (accents and case handled
 * naturally). Returns a new sorted array.
 * @param {string[]} files - The file paths to sort
 * @returns {string[]} The sorted file paths
 */
export function sortFiles(files) {
	return [...files].sort((a, b) => a.length - b.length || a.localeCompare(b));
}

/**
 * Mark directory entries with a trailing `/` so they are distinguishable from
 * files in the picker listing. Entries that cannot be stat'd (e.g., broken
 * symlinks) are left unmarked. Returns a new array.
 * @param {string[]} entries - The globbed paths (relative to cwd)
 * @param {string} cwd - The directory the glob was rooted at
 * @returns {Promise<string[]>} The entries with directories marked by `/`
 */
export async function markDirectories(entries, cwd) {
	const marked = [];
	for (const entry of entries) {
		try {
			const stats = await stat(`${cwd}/${entry}`);
			marked.push(stats.isDirectory() ? `${entry}/` : entry);
		} catch (_err) {
			marked.push(entry);
		}
	}
	return marked;
}

/**
 * FilePicker — a self-contained input + file list component.
 * Owns a single useInput handler for printable chars (insert at cursor),
 * backspace (delete before cursor), left/right (move cursor), up/down
 * (navigate list), Enter (select), and Escape (close).
 * @param {Object} props
 * @param {string} props.value - The current input text
 * @param {(value: string) => void} props.onChange - Callback when input changes
 * @param {() => void} props.onClose - Callback when the picker closes
 * @param {string} [props.cwd] - The working directory to glob
 */
export function FilePicker({ value, onChange, onClose, cwd }) {
	const [cursor, setCursor] = useState(value.length);
	const [files, setFiles] = useState([]);
	const [loaded, setLoaded] = useState(false);
	const [selectedIndex, setSelectedIndex] = useState(0);
	const filesRef = useRef([]);

	const { filter, tokenStart, tokenEnd } = useMemo(
		() => deriveFilter(value, cursor),
		[value, cursor],
	);

	// Glob the cwd once, cache the result, then filter in JS.
	useEffect(() => {
		let cancelled = false;
		const debounced = setTimeout(async () => {
			try {
				const results = await fg("**/*", {
					cwd,
					onlyFiles: false,
					ignore: EXCLUDED_DIRS,
					dot: false,
					deep: 10,
					followSymbolicLinks: false,
					suppressErrors: true,
				});
				if (!cancelled) {
					// Mark directories with a trailing `/` so they are
					// distinguishable from files, then sort once at cache time
					// using locale collation so the list is human-friendly
					// (accents and case handled naturally). Cap the cached list
					// so huge repos stay responsive.
					const marked = await markDirectories(results, cwd);
					const sorted = sortFiles(marked.slice(0, MAX_FILES));
					filesRef.current = sorted;
					setFiles(sorted);
					setLoaded(true);
				}
			} catch (_err) {
				if (!cancelled) {
					filesRef.current = [];
					setFiles([]);
					setLoaded(true);
				}
			}
		}, GLOB_DEBOUNCE_MS);

		return () => {
			cancelled = true;
			clearTimeout(debounced);
		};
	}, [cwd]);

	// Filter the cached file list in JS (substring match, case-insensitive).
	const filteredFiles = useMemo(() => {
		const needle = filter.toLowerCase();
		if (!needle) return filesRef.current;
		return filesRef.current.filter((f) => f.toLowerCase().includes(needle));
	}, [filter, files]);

	// Clamp selected index when the filtered list shrinks.
	const clampedIndex = Math.min(selectedIndex, Math.max(0, filteredFiles.length - 1));

	// Rotating window: show up to MAX_VISIBLE options around the selection.
	// Returns the visible slice and the start offset so the render can map a
	// visible position back to its index in the full filtered list.
	const { visibleFiles, windowStart } = useMemo(() => {
		if (filteredFiles.length <= MAX_VISIBLE) {
			return { visibleFiles: filteredFiles, windowStart: 0 };
		}
		const start = Math.max(0, Math.min(clampedIndex - 1, filteredFiles.length - MAX_VISIBLE));
		return { visibleFiles: filteredFiles.slice(start, start + MAX_VISIBLE), windowStart: start };
	}, [filteredFiles, clampedIndex]);

	useInput(
		(input, key) => {
			if (key.escape) {
				onClose?.();
				return;
			}
			if (key.leftArrow) {
				setCursor((prev) => Math.max(0, prev - 1));
				return;
			}
			if (key.rightArrow) {
				setCursor((prev) => Math.min(value.length, prev + 1));
				return;
			}
			if (key.upArrow) {
				if (filteredFiles.length === 0) return;
				setSelectedIndex((prev) => (prev <= 0 ? filteredFiles.length - 1 : prev - 1));
				return;
			}
			if (key.downArrow) {
				if (filteredFiles.length === 0) return;
				setSelectedIndex((prev) => (prev >= filteredFiles.length - 1 ? 0 : prev + 1));
				return;
			}
			if (key.return) {
				const selected = filteredFiles[clampedIndex];
				if (selected) {
					onChange(replaceToken(value, tokenStart, tokenEnd, selected));
					onClose?.();
				}
				return;
			}
			if (key.backspace || key.delete) {
				if (cursor > 0) {
					const next = value.slice(0, cursor - 1) + value.slice(cursor);
					onChange(next);
					setCursor((prev) => Math.max(0, prev - 1));
				}
				return;
			}
			// Printable characters (or a pasted run of them) insert at cursor.
			// eslint-disable-next-line no-control-regex
			if (input && !/[\u0000-\u001f\u007f-\u009f]/.test(input)) {
				const next = value.slice(0, cursor) + input + value.slice(cursor);
				onChange(next);
				setCursor((prev) => prev + input.length);
			}
		},
		{ isActive: true },
	);

	// Render the input text with a cursor indicator (replicating ink-text-input).
	const before = value.slice(0, cursor);
	const at = value[cursor] || " ";
	const after = value.slice(cursor + 1);

	return React.createElement(
		Box,
		{ flexDirection: "column", width: "100%" },
		React.createElement(
			Text,
			{ color: "white" },
			before,
			React.createElement(Text, { inverse: true }, at),
			after,
		),
		!loaded
			? React.createElement(Text, { color: "gray" }, " Loading files...")
			: filteredFiles.length === 0
				? null
				: visibleFiles.map((file, i) => {
						const isSelected = windowStart + i === clampedIndex;
						return React.createElement(
							Box,
							{ key: file, flexDirection: "row" },
							React.createElement(
								Text,
								{ color: isSelected ? "white" : "gray" },
								isSelected ? "→ " : "  ",
								file,
							),
						);
					}),
	);
}

export default FilePicker;
