import React from "react";
import { describe, it, afterEach, beforeEach } from "node:test";
import assert from "node:assert";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { render, Text } from "ink";
import { useMarkdownEntries } from "../../../src/tui/useMarkdownEntries.js";

let unmount;
let tempDir;

beforeEach(() => {
	delete process.env.CI;
	tempDir = null;
	Object.defineProperty(process, "stdin", {
		configurable: true,
		value: {
			isTTY: true,
			setRawMode: () => {},
			setEncoding: () => {},
			read: () => null,
			on: () => {},
			off: () => {},
			addListener: () => {},
			removeListener: () => {},
		},
	});
});

afterEach(async () => {
	if (unmount) unmount();
	if (tempDir) {
		await rm(tempDir, { recursive: true, force: true });
		tempDir = null;
	}
});

function Harness({ dir, transform, stateRef }) {
	const state = useMarkdownEntries(dir, transform);
	React.useEffect(() => {
		stateRef.current = state;
	});
	// Render the loading state so ink re-renders when the async load completes.
	return React.createElement(Text, null, `entries:${state.entries.length}:${state.loading}`);
}

function renderHarness(dir, transform) {
	const stateRef = { current: null };
	const { unmount: um } = render(React.createElement(Harness, { dir, transform, stateRef }));
	unmount = um;
	return stateRef;
}

async function waitForLoaded(stateRef, timeoutMs = 2000) {
	const start = Date.now();
	while (Date.now() - start < timeoutMs) {
		if (stateRef.current && stateRef.current.loading === false) return;
		await new Promise((r) => setTimeout(r, 20));
	}
	throw new Error("Timed out waiting for hook to finish loading");
}

describe("useMarkdownEntries", () => {
	it("loads entries from a fixture dir, filtering non-md files", async () => {
		tempDir = await mkdtemp(join(tmpdir(), "madz-md-"));
		await writeFile(join(tempDir, "a.md"), "---\ntitle: A\n---\nbody a");
		await writeFile(join(tempDir, "b.md"), "---\ntitle: B\n---\nbody b");
		await writeFile(join(tempDir, "ignore.txt"), "not markdown");

		const stateRef = renderHarness(tempDir, (file, filepath, st, frontmatter) => ({
			file,
			filepath,
			size: st.size,
			title: frontmatter.title,
		}));

		await waitForLoaded(stateRef);
		assert.strictEqual(stateRef.current.entries.length, 2);
		assert.strictEqual(stateRef.current.entries[0].title, "A");
		assert.strictEqual(stateRef.current.entries[1].title, "B");
		assert.strictEqual(stateRef.current.error, null);
	});

	it("returns an empty list for a missing dir without throwing", async () => {
		tempDir = await mkdtemp(join(tmpdir(), "madz-md-"));
		const missing = join(tempDir, "does-not-exist");

		const stateRef = renderHarness(missing, (file) => ({ file }));

		await waitForLoaded(stateRef);
		assert.deepStrictEqual(stateRef.current.entries, []);
	});

	it("applies the transform and skips null entries", async () => {
		tempDir = await mkdtemp(join(tmpdir(), "madz-md-"));
		await writeFile(join(tempDir, "keep.md"), "---\n---\nbody");
		await writeFile(join(tempDir, "skip.md"), "---\n---\nbody");

		const stateRef = renderHarness(tempDir, (file) => (file === "skip.md" ? null : { file }));

		await waitForLoaded(stateRef);
		assert.strictEqual(stateRef.current.entries.length, 1);
		assert.strictEqual(stateRef.current.entries[0].file, "keep.md");
	});
});
