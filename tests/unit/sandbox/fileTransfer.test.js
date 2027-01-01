import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { mkdtemp, rm, readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
	uploadFiles,
	downloadFiles,
	createFileTransfer,
	validateTransferPath,
	validateFileSize,
	validatePathsInSandbox,
	resolveFileContent,
	FileTransferError,
} from "../../../src/sandbox/fileTransfer.js";

describe("sandbox - fileTransfer", () => {
	let sandboxRoot;
	let hostDest;

	beforeEach(async () => {
		sandboxRoot = await mkdtemp(join(tmpdir(), "madz-sandbox-"));
		hostDest = await mkdtemp(join(tmpdir(), "madz-host-"));
	});

	afterEach(async () => {
		await rm(sandboxRoot, { recursive: true, force: true });
		await rm(hostDest, { recursive: true, force: true });
	});

	describe("validateTransferPath", () => {
		it("accepts valid relative paths", () => {
			const result = validateTransferPath("src/index.js", "/sandbox");
			assert.strictEqual(result, "src/index.js");
		});

		it("accepts nested relative paths", () => {
			const result = validateTransferPath("a/b/c/d.txt", "/sandbox");
			assert.strictEqual(result, "a/b/c/d.txt");
		});

		it("rejects empty string", () => {
			assert.throws(
				() => validateTransferPath("", "/sandbox"),
				(err) => err instanceof FileTransferError && err.code === "INVALID_PATH",
			);
		});

		it("rejects non-string input", () => {
			assert.throws(
				() => validateTransferPath(null, "/sandbox"),
				(err) => err instanceof FileTransferError && err.code === "INVALID_PATH",
			);
		});

		it("rejects null bytes in path", () => {
			assert.throws(
				() => validateTransferPath("file\0.txt", "/sandbox"),
				(err) => err instanceof FileTransferError && err.code === "INVALID_PATH",
			);
		});

		it("rejects absolute paths", () => {
			assert.throws(
				() => validateTransferPath("/etc/passwd", "/sandbox"),
				(err) => err instanceof FileTransferError && err.code === "PATH_TRAVERSAL",
			);
		});

		it("rejects Windows-style absolute paths", () => {
			assert.throws(
				() => validateTransferPath("C:\\Windows\\system32", "/sandbox"),
				(err) => err instanceof FileTransferError && err.code === "PATH_TRAVERSAL",
			);
		});

		it("rejects parent traversal", () => {
			assert.throws(
				() => validateTransferPath("../../../etc/passwd", "/sandbox"),
				(err) => err instanceof FileTransferError && err.code === "PATH_TRAVERSAL",
			);
		});

		it("rejects embedded traversal", () => {
			assert.throws(
				() => validateTransferPath("safe/../../etc/passwd", "/sandbox"),
				(err) => err instanceof FileTransferError && err.code === "PATH_TRAVERSAL",
			);
		});
	});

	describe("validateFileSize", () => {
		it("allows files within limit", () => {
			assert.doesNotThrow(() => validateFileSize(1024, 10485760, "test.txt"));
		});

		it("rejects files exceeding limit", () => {
			assert.throws(
				() => validateFileSize(20 * 1024 * 1024, 10 * 1024 * 1024, "big.bin"),
				(err) => err instanceof FileTransferError && err.code === "SIZE_LIMIT",
			);
		});

		it("allows files exactly at limit", () => {
			assert.doesNotThrow(() => validateFileSize(10485760, 10485760, "exact.bin"));
		});
	});

	describe("validatePathsInSandbox", () => {
		it("allows paths within sandbox scope", () => {
			assert.doesNotThrow(() => validatePathsInSandbox(["memory/test.md"], ["memory/"]));
		});

		it("rejects paths outside sandbox scope", () => {
			assert.throws(
				() => validatePathsInSandbox(["/etc/passwd"], ["memory/"]),
				(err) => err instanceof FileTransferError && err.code === "PATH_DENIED",
			);
		});
	});

	describe("resolveFileContent", () => {
		it("resolves Buffer content", async () => {
			const buf = Buffer.from("hello");
			const result = await resolveFileContent(buf, 1024);
			assert.ok(Buffer.isBuffer(result));
			assert.strictEqual(result.toString(), "hello");
		});

		it("resolves string content", async () => {
			const result = await resolveFileContent("hello world", 1024);
			assert.ok(Buffer.isBuffer(result));
			assert.strictEqual(result.toString(), "hello world");
		});

		it("resolves Uint8Array content", async () => {
			const arr = new Uint8Array([72, 101, 108, 108, 111]);
			const result = await resolveFileContent(arr, 1024);
			assert.ok(Buffer.isBuffer(result));
			assert.strictEqual(result.toString(), "Hello");
		});

		it("resolves content descriptor object", async () => {
			const result = await resolveFileContent({ content: "nested" }, 1024);
			assert.strictEqual(result.toString(), "nested");
		});

		it("resolves localPath descriptor", async () => {
			const localFile = join(hostDest, "source.txt");
			await writeFile(localFile, "from disk");
			const result = await resolveFileContent({ localPath: localFile }, 1024);
			assert.strictEqual(result.toString(), "from disk");
		});

		it("rejects oversized inline content", async () => {
			const big = "x".repeat(100);
			await assert.rejects(
				() => resolveFileContent(big, 50),
				(err) => err instanceof FileTransferError && err.code === "SIZE_LIMIT",
			);
		});

		it("rejects invalid content type", async () => {
			await assert.rejects(
				() => resolveFileContent(12345, 1024),
				(err) => err instanceof FileTransferError && err.code === "INVALID_CONTENT",
			);
		});
	});

	describe("uploadFiles", () => {
		it("uploads a single file", async () => {
			const result = await uploadFiles({ "test.txt": "hello sandbox" }, { sandboxRoot });
			assert.deepStrictEqual(result.uploaded, ["test.txt"]);
			assert.strictEqual(result.bytesWritten, 13);

			const content = await readFile(join(sandboxRoot, "test.txt"), "utf-8");
			assert.strictEqual(content, "hello sandbox");
		});

		it("uploads multiple files", async () => {
			const result = await uploadFiles(
				{
					"a.txt": "file a",
					"b/c.txt": "file c",
				},
				{ sandboxRoot },
			);
			assert.strictEqual(result.uploaded.length, 2);
			assert.strictEqual(await readFile(join(sandboxRoot, "a.txt"), "utf-8"), "file a");
			assert.strictEqual(await readFile(join(sandboxRoot, "b/c.txt"), "utf-8"), "file c");
		});

		it("creates nested directories", async () => {
			await uploadFiles({ "deep/nested/path/file.txt": "deep content" }, { sandboxRoot });
			const content = await readFile(join(sandboxRoot, "deep/nested/path/file.txt"), "utf-8");
			assert.strictEqual(content, "deep content");
		});

		it("handles Buffer content", async () => {
			const buf = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
			await uploadFiles({ "image.png": buf }, { sandboxRoot });
			const content = await readFile(join(sandboxRoot, "image.png"));
			assert.deepStrictEqual([...content], [0x89, 0x50, 0x4e, 0x47]);
		});

		it("returns empty result for empty file map", async () => {
			const result = await uploadFiles({}, { sandboxRoot });
			assert.deepStrictEqual(result, { uploaded: [], bytesWritten: 0 });
		});

		it("returns empty result for null files", async () => {
			const result = await uploadFiles(null, { sandboxRoot });
			assert.deepStrictEqual(result, { uploaded: [], bytesWritten: 0 });
		});

		it("rejects path traversal in upload", async () => {
			await assert.rejects(
				() => uploadFiles({ "../../../etc/evil": "bad" }, { sandboxRoot }),
				(err) => err instanceof FileTransferError && err.code === "PATH_TRAVERSAL",
			);
		});

		it("rejects oversized files", async () => {
			const big = "x".repeat(200);
			await assert.rejects(
				() => uploadFiles({ "big.txt": big }, { sandboxRoot, maxFileSize: 100 }),
				(err) => err instanceof FileTransferError && err.code === "SIZE_LIMIT",
			);
		});

		it("calls onProgress for each file", async () => {
			const progress = [];
			await uploadFiles(
				{ "a.txt": "aaa", "b.txt": "bbb" },
				{ sandboxRoot, onProgress: (p, b) => progress.push({ p, b }) },
			);
			assert.strictEqual(progress.length, 2);
			assert.strictEqual(progress[0].p, "a.txt");
			assert.strictEqual(progress[0].b, 3);
		});

		it("validates against allowedPaths when provided", async () => {
			await assert.rejects(
				() =>
					uploadFiles({ "test.txt": "content" }, { sandboxRoot, allowedPaths: ["nonexistent/"] }),
				(err) => err instanceof FileTransferError && err.code === "PATH_DENIED",
			);
		});
	});

	describe("downloadFiles", () => {
		beforeEach(async () => {
			await mkdir(join(sandboxRoot, "output"), { recursive: true });
			await writeFile(join(sandboxRoot, "output/result.txt"), "sandbox output");
			await writeFile(join(sandboxRoot, "output/data.json"), '{"ok":true}');
		});

		it("downloads a single file", async () => {
			const result = await downloadFiles(["output/result.txt"], { sandboxRoot });
			assert.strictEqual(result.size, 1);
			assert.strictEqual(result.get("output/result.txt").toString(), "sandbox output");
		});

		it("downloads multiple files", async () => {
			const result = await downloadFiles(["output/result.txt", "output/data.json"], {
				sandboxRoot,
			});
			assert.strictEqual(result.size, 2);
			assert.strictEqual(result.get("output/data.json").toString(), '{"ok":true}');
		});

		it("writes to destination when specified", async () => {
			await downloadFiles(["output/result.txt"], {
				sandboxRoot,
				destination: hostDest,
			});
			const content = await readFile(join(hostDest, "output/result.txt"), "utf-8");
			assert.strictEqual(content, "sandbox output");
		});

		it("returns empty map for empty paths", async () => {
			const result = await downloadFiles([], { sandboxRoot });
			assert.strictEqual(result.size, 0);
		});

		it("returns empty map for null paths", async () => {
			const result = await downloadFiles(null, { sandboxRoot });
			assert.strictEqual(result.size, 0);
		});

		it("rejects path traversal in download", async () => {
			await assert.rejects(
				() => downloadFiles(["../../../etc/passwd"], { sandboxRoot }),
				(err) => err instanceof FileTransferError && err.code === "PATH_TRAVERSAL",
			);
		});

		it("rejects oversized files", async () => {
			await writeFile(join(sandboxRoot, "big.bin"), "x".repeat(200));
			await assert.rejects(
				() => downloadFiles(["big.bin"], { sandboxRoot, maxFileSize: 100 }),
				(err) => err instanceof FileTransferError && err.code === "SIZE_LIMIT",
			);
		});

		it("throws on non-existent file", async () => {
			await assert.rejects(
				() => downloadFiles(["nonexistent.txt"], { sandboxRoot }),
				(err) => err.code === "ENOENT",
			);
		});
	});

	describe("createFileTransfer", () => {
		it("creates a handler with upload and download", async () => {
			const handler = createFileTransfer({ sandboxRoot });
			assert.ok(typeof handler.upload === "function");
			assert.ok(typeof handler.download === "function");
			assert.ok(typeof handler.mappings === "object");
		});

		it("upload uses configured defaults", async () => {
			const handler = createFileTransfer({
				sandboxRoot,
				maxFileSize: 1024,
			});
			const result = await handler.upload({ "test.txt": "hello" });
			assert.deepStrictEqual(result.uploaded, ["test.txt"]);
		});

		it("download uses configured defaults", async () => {
			await writeFile(join(sandboxRoot, "out.txt"), "content");
			const handler = createFileTransfer({ sandboxRoot });
			const result = await handler.download(["out.txt"]);
			assert.strictEqual(result.get("out.txt").toString(), "content");
		});

		it("preserves path mappings", () => {
			const mappings = { "./src": "/workspace/src" };
			const handler = createFileTransfer({
				sandboxRoot,
				pathMappings: mappings,
			});
			assert.deepStrictEqual(handler.mappings, mappings);
		});

		it("upload respects maxFileSize override", async () => {
			const handler = createFileTransfer({
				sandboxRoot,
				maxFileSize: 50,
			});
			await assert.rejects(
				() => handler.upload({ "big.txt": "x".repeat(100) }),
				(err) => err instanceof FileTransferError && err.code === "SIZE_LIMIT",
			);
		});

		it("upload allows maxFileSize override per call", async () => {
			const handler = createFileTransfer({
				sandboxRoot,
				maxFileSize: 50,
			});
			const result = await handler.upload({ "big.txt": "x".repeat(100) }, { maxFileSize: 200 });
			assert.deepStrictEqual(result.uploaded, ["big.txt"]);
		});
	});

	describe("FileTransferError", () => {
		it("has correct name and code", () => {
			const err = new FileTransferError("test", "CUSTOM");
			assert.strictEqual(err.name, "FileTransferError");
			assert.strictEqual(err.code, "CUSTOM");
			assert.strictEqual(err.message, "test");
		});

		it("defaults code to TRANSFER_ERROR", () => {
			const err = new FileTransferError("test");
			assert.strictEqual(err.code, "TRANSFER_ERROR");
		});

		it("extends Error", () => {
			const err = new FileTransferError("test");
			assert.ok(err instanceof Error);
		});
	});
});
