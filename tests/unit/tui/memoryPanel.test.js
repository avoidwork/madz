import { describe, it, afterEach, beforeEach } from "node:test";
import assert from "node:assert";
import React from "react";
import { renderToString, render } from "ink";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Writable } from "node:stream";
import { MemoryPanel, shouldUseSplitLayout } from "../../../src/tui/memoryPanel.js";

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

describe("shouldUseSplitLayout", () => {
	it("uses the split layout on wide terminals", () => {
		assert.strictEqual(shouldUseSplitLayout(80), true);
		assert.strictEqual(shouldUseSplitLayout(120), true);
	});

	it("falls back to the stacked layout on narrow terminals", () => {
		assert.strictEqual(shouldUseSplitLayout(79), false);
		assert.strictEqual(shouldUseSplitLayout(40), false);
	});
});

describe("MemoryPanel", () => {
	it("renders the memories header", () => {
		const result = renderToString(
			React.createElement(MemoryPanel, {
				config: {},
				activeView: "memories",
			}),
		);
		assert.ok(result.includes("Memories"));
	});

	it("renders the loading state", () => {
		const result = renderToString(
			React.createElement(MemoryPanel, {
				config: {},
				activeView: "memories",
			}),
		);
		assert.ok(result.includes("Loading memories..."));
	});

	it("renders the detail viewer content inset from the border with paddingX and paddingY", async () => {
		tempDir = await mkdtemp(join(tmpdir(), "madz-mem-"));
		await writeFile(join(tempDir, "test.md"), "---\ntitle: Test\n---\nhello body");

		let captured = "";
		const stdout = new Writable({
			write(chunk, _enc, cb) {
				captured += chunk.toString();
				cb();
			},
		});
		stdout.isTTY = true;

		const { unmount: um } = render(
			React.createElement(MemoryPanel, {
				config: { cwd: tempDir, memory: { contextDir: "." } },
				activeView: "memories",
			}),
			{ stdout, debug: true },
		);
		unmount = um;
		await new Promise((r) => setTimeout(r, 500));

		// The detail viewer Box applies paddingX: 1 and paddingY: 1, so the
		// frontmatter and body content are inset by one space from the border
		// and there is vertical breathing room above and below the content.
		assert.ok(captured.includes("  title: Test"), "frontmatter should be inset by one space");
		assert.ok(captured.includes(" hello body"), "body should be inset by one space");
		// The single-line border renders around the padded content.
		assert.ok(captured.includes("┌"), "detail viewer border should render");
		assert.ok(captured.includes("└"), "detail viewer border should render");
	});
});
