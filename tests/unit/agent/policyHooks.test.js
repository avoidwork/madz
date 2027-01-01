/**
 * Backend policy hooks tests.
 * Covers the hook registry, fail-closed runner, backend wrapper, built-in
 * hooks (quota, contentFilter, auditLog), config schema validation, and an
 * integration test wiring a quota hook around a composite backend.
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CompositeBackend, FilesystemBackend } from "deepagents";
import {
	POLICY_OPERATIONS,
	registerPolicyHook,
	getPolicyHook,
	listPolicyHooks,
	resolvePolicyDefinition,
	createPolicyHookRunner,
	withPolicyHooks,
	createQuotaHook,
	createContentFilterHook,
	createAuditLogHook,
} from "../../../src/agent/policyHooks.js";
import { SandboxScopeSchema } from "../../../src/config/schemas/sandbox.js";

describe("policy hook registry", () => {
	it("should expose the interceptable operations", () => {
		assert.deepStrictEqual([...POLICY_OPERATIONS], ["read", "readRaw", "write", "edit", "delete"]);
	});

	it("should register and resolve hooks by name", () => {
		const fn = () => ({ allowed: true });
		registerPolicyHook("test-registry-hook", fn);
		assert.strictEqual(getPolicyHook("test-registry-hook"), fn);
		assert.ok(listPolicyHooks().includes("test-registry-hook"));
	});

	it("should register the built-in hooks", () => {
		const names = listPolicyHooks();
		assert.ok(names.includes("quota"), "quota should be registered");
		assert.ok(names.includes("contentFilter"), "contentFilter should be registered");
		assert.ok(names.includes("auditLog"), "auditLog should be registered");
	});

	it("should reject invalid registrations", () => {
		assert.throws(() => registerPolicyHook("", () => ({ allowed: true })), /non-empty string/);
		assert.throws(() => registerPolicyHook("bad-fn", "not a function"), /must be a function/);
	});
});

describe("resolvePolicyDefinition", () => {
	it("should resolve a known hook with defaults", () => {
		const resolved = resolvePolicyDefinition({
			name: "q",
			hook: "quota",
			options: { maxBytes: 5 },
		});
		assert.strictEqual(resolved.hook, "quota");
		assert.strictEqual(resolved.operations, null, "no restriction means all operations");
		assert.deepStrictEqual(resolved.options, { maxBytes: 5 });
	});

	it("should filter operations to known policy operations", () => {
		const resolved = resolvePolicyDefinition({
			hook: "auditLog",
			operations: ["write", "bogus"],
		});
		assert.deepStrictEqual(resolved.operations, ["write"]);
	});

	it("should return null for an unknown hook name", () => {
		assert.strictEqual(resolvePolicyDefinition({ hook: "no-such-hook" }), null);
		assert.strictEqual(resolvePolicyDefinition(undefined), null);
	});
});

describe("createPolicyHookRunner", () => {
	it("should allow when all hooks allow", async () => {
		const runner = createPolicyHookRunner([
			{ name: "a", hook: "auditLog" },
			{ name: "b", hook: "contentFilter", options: { denyPatterns: ["SECRET"] } },
		]);
		const verdict = await runner.check("write", { path: "/x.txt", content: "hello" });
		assert.strictEqual(verdict.allowed, true, `unexpected denial: ${verdict.reason}`);
	});

	it("should deny when the content filter matches", async () => {
		const runner = createPolicyHookRunner([
			{ name: "cf", hook: "contentFilter", options: { denyPatterns: ["SECRET"] } },
		]);
		const verdict = await runner.check("write", { path: "/x.txt", content: "leak SECRET" });
		assert.strictEqual(verdict.allowed, false);
		assert.match(verdict.reason, /deny pattern/);
	});

	it("should deny when a hook returns allowed false with a reason", async () => {
		registerPolicyHook("test-deny", () => ({ allowed: false, reason: "nope" }));
		const runner = createPolicyHookRunner([{ name: "d", hook: "test-deny" }]);
		const verdict = await runner.check("write", { path: "/x.txt", content: "hi" });
		assert.strictEqual(verdict.allowed, false);
		assert.match(verdict.reason, /nope/);
	});

	it("should deny with a default reason when the hook omits one", async () => {
		registerPolicyHook("test-deny-bare", () => ({ allowed: false }));
		const runner = createPolicyHookRunner([{ name: "d", hook: "test-deny-bare" }]);
		const verdict = await runner.check("write", { path: "/x.txt", content: "hi" });
		assert.strictEqual(verdict.allowed, false);
		assert.match(verdict.reason, /denied by policy hook/);
	});

	it("should deny and surface the error when a hook throws", async () => {
		registerPolicyHook("test-throw", () => {
			throw new Error("boom");
		});
		const runner = createPolicyHookRunner([{ name: "t", hook: "test-throw" }]);
		const verdict = await runner.check("write", { path: "/x.txt", content: "hi" });
		assert.strictEqual(verdict.allowed, false);
		assert.match(verdict.reason, /boom/);
	});

	it("should deny when a hook returns a malformed shape", async () => {
		registerPolicyHook("test-malformed", () => "allowed");
		const runner = createPolicyHookRunner([{ name: "m", hook: "test-malformed" }]);
		const verdict = await runner.check("write", { path: "/x.txt", content: "hi" });
		assert.strictEqual(verdict.allowed, false);
		assert.match(verdict.reason, /malformed/);

		registerPolicyHook("test-malformed-2", () => ({ allowed: "yes" }));
		const runner2 = createPolicyHookRunner([{ name: "m2", hook: "test-malformed-2" }]);
		const verdict2 = await runner2.check("write", { path: "/x.txt", content: "hi" });
		assert.strictEqual(verdict2.allowed, false);
	});

	it("should run hooks in order and short-circuit on first denial", async () => {
		const calls = [];
		registerPolicyHook("test-order-a", () => {
			calls.push("a");
			return { allowed: false, reason: "first" };
		});
		registerPolicyHook("test-order-b", () => {
			calls.push("b");
			return { allowed: true };
		});
		const runner = createPolicyHookRunner([
			{ name: "a", hook: "test-order-a" },
			{ name: "b", hook: "test-order-b" },
		]);
		const verdict = await runner.check("write", { path: "/x.txt", content: "hi" });
		assert.strictEqual(verdict.allowed, false);
		assert.deepStrictEqual(calls, ["a"], "second hook must not run after first denial");
	});

	it("should pass content for write-class ops and omit it for read-class ops", async () => {
		let writeCtx;
		let readCtx;
		registerPolicyHook("test-capture-write", (ctx) => {
			writeCtx = ctx;
			return { allowed: true };
		});
		registerPolicyHook("test-capture-read", (ctx) => {
			readCtx = ctx;
			return { allowed: true };
		});
		const runner = createPolicyHookRunner([
			{ name: "w", hook: "test-capture-write" },
			{ name: "r", hook: "test-capture-read" },
		]);
		await runner.check("write", { path: "/x.txt", content: "payload", agent: "agent-1" });
		assert.strictEqual(writeCtx.content, "payload");
		assert.strictEqual(writeCtx.operation, "write");
		assert.strictEqual(writeCtx.path, "/x.txt");
		assert.strictEqual(writeCtx.agent, "agent-1");
		await runner.check("read", { path: "/x.txt" });
		assert.strictEqual("content" in readCtx, false, "read hooks must not receive content");
	});

	it("should honor the operations restriction", async () => {
		let called = false;
		registerPolicyHook("test-write-only", () => {
			called = true;
			return { allowed: false, reason: "write blocked" };
		});
		const runner = createPolicyHookRunner([
			{ name: "wo", hook: "test-write-only", operations: ["write"] },
		]);
		const readVerdict = await runner.check("read", { path: "/x.txt" });
		assert.strictEqual(readVerdict.allowed, true);
		assert.strictEqual(called, false);
		const writeVerdict = await runner.check("write", { path: "/x.txt", content: "x" });
		assert.strictEqual(writeVerdict.allowed, false);
	});

	it("should support async hooks", async () => {
		registerPolicyHook("test-async", async () => {
			await Promise.resolve();
			return { allowed: false, reason: "async deny" };
		});
		const runner = createPolicyHookRunner([{ name: "as", hook: "test-async" }]);
		const verdict = await runner.check("write", { path: "/x.txt", content: "x" });
		assert.strictEqual(verdict.allowed, false);
		assert.match(verdict.reason, /async deny/);
	});

	it("should skip unknown hook names with a warning", async () => {
		const runner = createPolicyHookRunner([{ name: "u", hook: "no-such-hook" }]);
		assert.strictEqual(runner.size, 0);
		const verdict = await runner.check("write", { path: "/x.txt", content: "x" });
		assert.strictEqual(verdict.allowed, true);
	});

	it("should allow everything with no definitions", async () => {
		const runner = createPolicyHookRunner([]);
		const verdict = await runner.check("delete", { path: "/x.txt" });
		assert.strictEqual(verdict.allowed, true);
	});
});

describe("withPolicyHooks wrapper", () => {
	/** Build a minimal fake backend recording calls. */
	function fakeBackend() {
		const calls = [];
		return {
			calls,
			routePrefixes: ["/memories/"],
			async read(filePath) {
				calls.push(["read", filePath]);
				return { content: "data" };
			},
			async readRaw(filePath) {
				calls.push(["readRaw", filePath]);
				return { data: new Uint8Array([1]) };
			},
			async write(filePath, content) {
				calls.push(["write", filePath, content]);
				return { path: filePath };
			},
			async edit(filePath, oldString, newString) {
				calls.push(["edit", filePath, oldString, newString]);
				return { path: filePath, occurrences: 1 };
			},
			async delete(filePath) {
				calls.push(["delete", filePath]);
				return { path: filePath };
			},
			async ls(dirPath) {
				calls.push(["ls", dirPath]);
				return { files: [] };
			},
		};
	}

	it("should delegate all operations when the runner allows", async () => {
		const backend = fakeBackend();
		const wrapped = withPolicyHooks(backend, createPolicyHookRunner([]));
		assert.deepStrictEqual(await wrapped.read("/a.txt"), { content: "data" });
		assert.deepStrictEqual(await wrapped.write("/a.txt", "x"), { path: "/a.txt" });
		assert.deepStrictEqual(await wrapped.edit("/a.txt", "a", "b"), {
			path: "/a.txt",
			occurrences: 1,
		});
		assert.deepStrictEqual(await wrapped.delete("/a.txt"), { path: "/a.txt" });
		assert.deepStrictEqual(await wrapped.readRaw("/a.txt"), { data: new Uint8Array([1]) });
		assert.deepStrictEqual(await wrapped.ls("/"), { files: [] });
		assert.strictEqual(backend.calls.length, 6);
	});

	it("should return structured denials without touching the backend", async () => {
		registerPolicyHook("test-block-all", () => ({ allowed: false, reason: "blocked" }));
		const backend = fakeBackend();
		const wrapped = withPolicyHooks(
			backend,
			createPolicyHookRunner([{ name: "b", hook: "test-block-all" }]),
		);
		const result = await wrapped.write("/a.txt", "x");
		assert.match(result.error, /policy denied \(write\): blocked/);
		assert.strictEqual(backend.calls.length, 0, "backend must not be invoked on denial");

		const readResult = await wrapped.read("/a.txt");
		assert.match(readResult.error, /policy denied \(read\)/);
		assert.strictEqual(backend.calls.length, 0);
	});

	it("should forward content to hooks for write and edit only", async () => {
		const seen = [];
		registerPolicyHook("test-capture-args", (ctx) => {
			seen.push(ctx);
			return { allowed: true };
		});
		const backend = fakeBackend();
		const wrapped = withPolicyHooks(
			backend,
			createPolicyHookRunner([{ name: "c", hook: "test-capture-args" }]),
		);
		await wrapped.write("/a.txt", "payload");
		await wrapped.edit("/a.txt", "old", "new");
		await wrapped.read("/a.txt");
		assert.strictEqual(seen[0].content, "payload");
		assert.strictEqual(seen[1].content, "new", "edit hooks receive the replacement string");
		assert.strictEqual("content" in seen[2], false);
	});

	it("should forward non-intercepted members unchanged", () => {
		const backend = fakeBackend();
		const wrapped = withPolicyHooks(backend, createPolicyHookRunner([]));
		assert.deepStrictEqual(wrapped.routePrefixes, ["/memories/"]);
	});
});

describe("built-in hooks", () => {
	it("quota should allow writes within budget and deny beyond it", () => {
		const hook = createQuotaHook({ maxBytes: 10 });
		assert.deepStrictEqual(hook({ operation: "write", path: "/a", content: "12345" }), {
			allowed: true,
		});
		const denied = hook({ operation: "write", path: "/b", content: "12345678901234" });
		assert.strictEqual(denied.allowed, false);
		assert.match(denied.reason, /quota exceeded/);
	});

	it("quota should count cumulative bytes across writes", () => {
		const hook = createQuotaHook({ maxBytes: 10 });
		assert.strictEqual(hook({ operation: "write", path: "/a", content: "12345" }).allowed, true);
		assert.strictEqual(hook({ operation: "write", path: "/b", content: "12345" }).allowed, true);
		assert.strictEqual(hook({ operation: "write", path: "/c", content: "1" }).allowed, false);
	});

	it("quota should allow read operations untouched", () => {
		const hook = createQuotaHook({ maxBytes: 5 });
		assert.strictEqual(hook({ operation: "read", path: "/a" }).allowed, true);
	});

	it("quota should reject a non-positive budget", () => {
		assert.throws(() => createQuotaHook({ maxBytes: 0 }), /positive maxBytes/);
		assert.throws(() => createQuotaHook({}), /positive maxBytes/);
	});

	it("contentFilter should deny matching content and allow the rest", () => {
		const hook = createContentFilterHook({ denyPatterns: ["SECRET"] });
		const denied = hook({ operation: "write", path: "/a", content: "has SECRET inside" });
		assert.strictEqual(denied.allowed, false);
		assert.match(denied.reason, /deny pattern/);
		assert.strictEqual(hook({ operation: "write", path: "/a", content: "clean" }).allowed, true);
		assert.strictEqual(
			hook({ operation: "read", path: "/a" }).allowed,
			true,
			"read operations pass through",
		);
	});

	it("contentFilter should reject empty denyPatterns", () => {
		assert.throws(() => createContentFilterHook({ denyPatterns: [] }), /denyPatterns/);
		assert.throws(() => createContentFilterHook({}), /denyPatterns/);
	});

	it("auditLog should always allow", () => {
		const hook = createAuditLogHook();
		assert.deepStrictEqual(hook({ operation: "write", path: "/a" }), { allowed: true });
		assert.deepStrictEqual(hook({ operation: "delete", path: "/b" }), { allowed: true });
	});
});

describe("sandbox.policyHooks config schema", () => {
	it("should default to an empty list", () => {
		const parsed = SandboxScopeSchema.parse({});
		assert.deepStrictEqual(parsed.policyHooks, []);
	});

	it("should accept valid hook definitions", () => {
		const parsed = SandboxScopeSchema.parse({
			policyHooks: [
				{ name: "q", hook: "quota", operations: ["write"], options: { maxBytes: 1024 } },
				{ name: "audit", hook: "auditLog" },
			],
		});
		assert.strictEqual(parsed.policyHooks.length, 2);
		assert.strictEqual(parsed.policyHooks[0].options.maxBytes, 1024);
	});

	it("should reject an unknown hook name", () => {
		assert.throws(
			() => SandboxScopeSchema.parse({ policyHooks: [{ name: "x", hook: "nope" }] }),
			/unknown policy hook/,
		);
	});

	it("should reject malformed hook definitions", () => {
		assert.throws(() => SandboxScopeSchema.parse({ policyHooks: [{ hook: "quota" }] }));
		assert.throws(() => SandboxScopeSchema.parse({ policyHooks: [{ name: "x" }] }));
	});
});

describe("policy hooks integration with CompositeBackend", () => {
	it("should reject writes past quota and leave the backend untouched", async () => {
		const dir = mkdtempSync(join(tmpdir(), "madz-policy-"));
		try {
			const inner = new FilesystemBackend({ rootDir: dir, virtualMode: false });
			const composite = new CompositeBackend(inner, {});
			const wrapped = withPolicyHooks(
				composite,
				createPolicyHookRunner([
					{ name: "q", hook: "quota", operations: ["write", "edit"], options: { maxBytes: 16 } },
				]),
			);

			const first = await wrapped.write(join(dir, "big.txt"), "0123456789");
			assert.strictEqual(first.error, undefined, "first write within quota");

			const second = await wrapped.write(join(dir, "big.txt"), "0123456789abcde");
			assert.match(second.error, /policy denied \(write\): quota exceeded/);

			// The oversized write never reached the backend.
			const raw = await inner.readRaw(join(dir, "big.txt"));
			const storedText = raw?.data?.content ?? "";
			assert.strictEqual(storedText, "0123456789", "oversized content must not be stored");

			// Reads are unaffected by a write-scoped quota hook.
			const read = await wrapped.read(join(dir, "big.txt"));
			assert.strictEqual(read.error, undefined, "reads pass through");
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it("should pass through unchanged with no hooks configured", async () => {
		const dir = mkdtempSync(join(tmpdir(), "madz-policy-"));
		try {
			const inner = new FilesystemBackend({ rootDir: dir, virtualMode: false });
			const wrapped = withPolicyHooks(new CompositeBackend(inner, {}), createPolicyHookRunner([]));
			const result = await wrapped.write(join(dir, "plain.txt"), "hello");
			assert.strictEqual(result.error, undefined);
			const raw = await inner.readRaw(join(dir, "plain.txt"));
			assert.strictEqual(raw?.data?.content, "hello");
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});
