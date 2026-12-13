/**
 * Shared React hook for loading markdown entries from a directory.
 *
 * Centralizes the async-load-with-cancellation skeleton used by the memory and
 * sessions panels: readdir (with failure fallback), filter `.md` files, then
 * stat/readFile/parseFrontmatter each file and build an entry via a per-panel
 * transform. Handles the cancelled flag so no state updates occur after unmount.
 *
 * @module tui/useMarkdownEntries
 */

import { useEffect, useState } from "react";
import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { parseFrontmatter } from "../memory/reader.js";

/**
 * Load markdown entries from a directory.
 * @param {string} dir - Directory to scan for `.md` files
 * @param {(file: string, filepath: string, stat: object, frontmatter: object, content: string) => object} transform
 *   Per-file transform building the entry shape. Return `null` to skip a file.
 * @returns {{ entries: object[], loading: boolean, error: string | null }} Loaded entries and load state
 */
export function useMarkdownEntries(dir, transform) {
	const [entries, setEntries] = useState([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState(null);

	useEffect(() => {
		let cancelled = false;
		async function load() {
			try {
				let files;
				try {
					files = await readdir(dir);
				} catch (_err) {
					if (!cancelled) {
						setEntries([]);
						setLoading(false);
					}
					return;
				}
				const mdFiles = files.filter((f) => f.endsWith(".md"));
				const loaded = [];
				for (const file of mdFiles) {
					try {
						const filepath = join(dir, file);
						const st = await stat(filepath);
						const content = await readFile(filepath, "utf-8");
						const { frontmatter } = parseFrontmatter(content);
						const entry = transform(file, filepath, st, frontmatter, content);
						if (entry !== null && entry !== undefined) loaded.push(entry);
					} catch (_err) {
						// skip unreadable files
					}
				}
				if (!cancelled) {
					setEntries(loaded);
					setLoading(false);
				}
			} catch (err) {
				if (!cancelled) {
					setError(err.message);
					setLoading(false);
				}
			}
		}
		load();
		return () => {
			cancelled = true;
		};
	}, [dir, transform]);

	return { entries, loading, error };
}
