import { describe, it } from "node:test";
import assert from "node:assert";
import React from "react";
import { renderToString } from "ink";
import {
	deriveFilter,
	shouldOpenPicker,
	replaceToken,
	sortFiles,
	markDirectories,
	MAX_VISIBLE,
	FilePicker,
} from "../../../src/tui/filePicker.js";

describe("deriveFilter", () => {
	it("is active when cursor is within an @ token", () => {
		const result = deriveFilter("read @src/config", 11);
		assert.strictEqual(result.active, true);
		assert.strictEqual(result.filter, "src/c");
		assert.strictEqual(result.tokenStart, 5);
		assert.strictEqual(result.tokenEnd, 16);
	});

	it("is inactive when there is no @", () => {
		const result = deriveFilter("read src/config", 11);
		assert.strictEqual(result.active, false);
	});

	it("is inactive when cursor is before the @", () => {
		const result = deriveFilter("read @src/config", 3);
		assert.strictEqual(result.active, false);
	});

	it("is inactive when cursor is at the @ position", () => {
		const result = deriveFilter("read @src/config", 5);
		assert.strictEqual(result.active, false);
	});

	it("clamps cursor to value length", () => {
		const result = deriveFilter("read @src", 100);
		assert.strictEqual(result.active, true);
		assert.strictEqual(result.filter, "src");
	});

	it("treats glob metacharacters literally", () => {
		const result = deriveFilter("read @src/*.js", 14);
		assert.strictEqual(result.active, true);
		assert.strictEqual(result.filter, "src/*.js");
	});

	it("is inactive when @ is mid-string (git URL)", () => {
		const result = deriveFilter("git@github.com:owner/repo.git", 25);
		assert.strictEqual(result.active, false);
	});

	it("is inactive when @ is not preceded by a space", () => {
		const result = deriveFilter("git@github.com", 12);
		assert.strictEqual(result.active, false);
	});

	it("is inactive when @ is followed by a space", () => {
		const result = deriveFilter("read @ src", 7);
		assert.strictEqual(result.active, false);
	});

	it("is inactive when @ is not at the end of input", () => {
		const result = deriveFilter("read @src/config", 3);
		assert.strictEqual(result.active, false);
	});

	it("is active when @ is at the start of the input", () => {
		const result = deriveFilter("@src/config", 8);
		assert.strictEqual(result.active, true);
		assert.strictEqual(result.filter, "src/con");
		assert.strictEqual(result.tokenStart, 0);
		assert.strictEqual(result.tokenEnd, 11);
	});

	it("is inactive on a bare @", () => {
		const result = deriveFilter("@", 1);
		assert.strictEqual(result.active, false);
	});

	it("is inactive when @ is followed by a space at the start", () => {
		const result = deriveFilter("@ src", 2);
		assert.strictEqual(result.active, false);
	});

	it("is inactive when @ is preceded by a non-space whitespace", () => {
		const result = deriveFilter("read\t@src", 8);
		assert.strictEqual(result.active, false);
	});

	it("is active when the token is followed by whitespace", () => {
		const result = deriveFilter("read @src config", 9);
		assert.strictEqual(result.active, true);
		assert.strictEqual(result.filter, "src");
		assert.strictEqual(result.tokenStart, 5);
		assert.strictEqual(result.tokenEnd, 9);
	});

	it("is inactive when @ is mid-word (he@he)", () => {
		const result = deriveFilter("he@he", 5);
		assert.strictEqual(result.active, false);
	});

	it("is active when the token contains a hyphen in the middle", () => {
		const result = deriveFilter("read @my-config.js", 18);
		assert.strictEqual(result.active, true);
		assert.strictEqual(result.filter, "my-config.js");
	});

	it("is active when the token starts with a hyphenated filename", () => {
		const result = deriveFilter("@-config.js", 11);
		assert.strictEqual(result.active, true);
		assert.strictEqual(result.filter, "-config.js");
	});

	it("is active on a typo filter that matches no files", () => {
		// A typo like `@src/confg` (where `confg` does not exist) still yields an
		// active filter, which is the precondition for the empty-message branch
		// to render. The fix removes that branch so the input line is never
		// obscured by a " No matching files." message.
		const result = deriveFilter("read @src/confg", 15);
		assert.strictEqual(result.active, true);
		assert.strictEqual(result.filter, "src/confg");
	});
});

describe("FilePicker render", () => {
	it("does not render a 'No matching files.' empty message", () => {
		// renderToString is synchronous and does not run effects, so the
		// component renders in its initial (not-loaded) state. The empty-message
		// branch must never render the " No matching files." text regardless of
		// load state, so the input line is never obscured by a typo.
		const result = renderToString(
			React.createElement(FilePicker, {
				value: "read @src/confg",
				onChange: () => {},
				onClose: () => {},
				cwd: "/tmp",
			}),
		);
		assert.ok(typeof result === "string");
		assert.ok(!result.includes("No matching files."));
	});

	it("always renders the typed input line", () => {
		const result = renderToString(
			React.createElement(FilePicker, {
				value: "read @src/confg",
				onChange: () => {},
				onClose: () => {},
				cwd: "/tmp",
			}),
		);
		assert.ok(result.includes("read @src/confg"));
	});
});

describe("shouldOpenPicker", () => {
	it("opens on a valid @ token at a word boundary", () => {
		assert.strictEqual(shouldOpenPicker("read @src/config"), true);
	});

	it("opens on @ at the start of the input", () => {
		assert.strictEqual(shouldOpenPicker("@src/config"), true);
	});

	it("does not open on @ mid-word (he@he)", () => {
		assert.strictEqual(shouldOpenPicker("he@he"), false);
	});

	it("does not open on @ mid-string (git URL)", () => {
		assert.strictEqual(shouldOpenPicker("git@github.com:owner/repo.git"), false);
	});

	it("does not open on @ not preceded by a space", () => {
		assert.strictEqual(shouldOpenPicker("git@github.com"), false);
	});

	it("does not open on a bare @", () => {
		assert.strictEqual(shouldOpenPicker("@"), false);
	});

	it("does not open on @ followed by a space", () => {
		assert.strictEqual(shouldOpenPicker("read @ src"), false);
	});

	it("does not open when there is no @", () => {
		assert.strictEqual(shouldOpenPicker("read src/config"), false);
	});
});

describe("replaceToken", () => {
	it("replaces the @ token with the selected path and appends a space", () => {
		const result = replaceToken("read @src/config", 5, 16, "src/config/loader.js");
		assert.strictEqual(result, "read src/config/loader.js ");
	});

	it("does not quote paths without whitespace", () => {
		const result = replaceToken("read @src", 5, 9, "src/index.js");
		assert.strictEqual(result, "read src/index.js ");
	});

	it("does not append a space when the token is already followed by whitespace", () => {
		const result = replaceToken("read @src config", 5, 9, "src/index.js");
		assert.strictEqual(result, "read src/index.js  config");
	});
});

describe("sortFiles", () => {
	it("sorts by length (shortest first), then locale", () => {
		const result = sortFiles(["src/very-long.js", "src/a.js", "src/mid.js"]);
		assert.deepStrictEqual(result, ["src/a.js", "src/mid.js", "src/very-long.js"]);
	});

	it("uses locale collation as a tiebreaker for equal lengths", () => {
		const result = sortFiles(["src/z.js", "src/a.js", "src/m.js"]);
		assert.deepStrictEqual(result, ["src/a.js", "src/m.js", "src/z.js"]);
	});

	it("returns a new array without mutating the input", () => {
		const input = ["src/z.js", "src/a.js"];
		const result = sortFiles(input);
		assert.deepStrictEqual(result, ["src/a.js", "src/z.js"]);
		assert.deepStrictEqual(input, ["src/z.js", "src/a.js"]);
	});

	it("handles case and accents naturally as a tiebreaker", () => {
		const result = sortFiles(["src/é.js", "src/E.js", "src/a.js"]);
		assert.deepStrictEqual(result, ["src/a.js", "src/E.js", "src/é.js"]);
	});
});

describe("markDirectories", () => {
	it("marks directory entries with a trailing slash", async () => {
		const fs = await import("node:fs/promises");
		const os = await import("node:os");
		const path = await import("node:path");
		const dir = await fs.mkdtemp(path.join(os.tmpdir(), "filepicker-"));
		try {
			await fs.mkdir(path.join(dir, "subdir"));
			await fs.writeFile(path.join(dir, "file.txt"), "x");
			const marked = await markDirectories(["subdir", "file.txt"], dir);
			assert.deepStrictEqual(marked, ["subdir/", "file.txt"]);
		} finally {
			await fs.rm(dir, { recursive: true, force: true });
		}
	});

	it("leaves entries that cannot be stat'd unmarked", async () => {
		const fs = await import("node:fs/promises");
		const os = await import("node:os");
		const path = await import("node:path");
		const dir = await fs.mkdtemp(path.join(os.tmpdir(), "filepicker-"));
		try {
			const marked = await markDirectories(["missing"], dir);
			assert.deepStrictEqual(marked, ["missing"]);
		} finally {
			await fs.rm(dir, { recursive: true, force: true });
		}
	});

	it("marks empty directories", async () => {
		const fs = await import("node:fs/promises");
		const os = await import("node:os");
		const path = await import("node:path");
		const dir = await fs.mkdtemp(path.join(os.tmpdir(), "filepicker-"));
		try {
			await fs.mkdir(path.join(dir, "empty"));
			const marked = await markDirectories(["empty"], dir);
			assert.deepStrictEqual(marked, ["empty/"]);
		} finally {
			await fs.rm(dir, { recursive: true, force: true });
		}
	});
});

describe("MAX_VISIBLE", () => {
	it("is 3", () => {
		assert.strictEqual(MAX_VISIBLE, 3);
	});
});
