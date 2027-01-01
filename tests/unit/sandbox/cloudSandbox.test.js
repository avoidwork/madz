import { describe, it } from "node:test";
import assert from "node:assert";
import { SandboxBackend } from "../../../src/sandbox/providers/base.js";
import {
	createSandboxBackend,
	resolveSandboxBackend,
	SUPPORTED_PROVIDERS,
} from "../../../src/sandbox/providers/index.js";
import {
	CloudSandboxSchema,
	CLOUD_SANDBOX_PROVIDERS,
	CLOUD_SANDBOX_SCOPES,
} from "../../../src/config/schemas/cloudSandbox.js";

describe("SandboxBackend (base)", () => {
	it("throws when no provider is configured", () => {
		assert.throws(() => new SandboxBackend(null), /requires a provider/);
		assert.throws(() => new SandboxBackend({}), /requires a provider/);
	});

	it("exposes provider identifier", () => {
		const backend = new SandboxBackend({ provider: "e2b" });
		assert.strictEqual(backend.provider, "e2b");
	});

	it("starts not destroyed", () => {
		const backend = new SandboxBackend({ provider: "e2b" });
		assert.strictEqual(backend.destroyed, false);
		assert.strictEqual(backend.sandboxId, null);
	});

	describe("validateCommand", () => {
		it("accepts a valid command", () => {
			const backend = new SandboxBackend({ provider: "e2b" });
			assert.doesNotThrow(() => backend.validateCommand("echo hello"));
		});

		it("rejects empty command", () => {
			const backend = new SandboxBackend({ provider: "e2b" });
			assert.throws(() => backend.validateCommand(""), /non-empty string/);
			assert.throws(() => backend.validateCommand("   "), /non-empty string/);
		});

		it("rejects non-string command", () => {
			const backend = new SandboxBackend({ provider: "e2b" });
			assert.throws(() => backend.validateCommand(null), /non-empty string/);
			assert.throws(() => backend.validateCommand(42), /non-empty string/);
		});

		it("rejects command exceeding 1MB", () => {
			const backend = new SandboxBackend({ provider: "e2b" });
			const huge = "x".repeat(1_000_001);
			assert.throws(() => backend.validateCommand(huge), /maximum length/);
		});
	});

	describe("validatePaths", () => {
		it("accepts valid paths", () => {
			const backend = new SandboxBackend({ provider: "e2b" });
			assert.doesNotThrow(() => backend.validatePaths(["/home/user/file.txt", "/tmp/out"]));
		});

		it("rejects directory traversal", () => {
			const backend = new SandboxBackend({ provider: "e2b" });
			assert.throws(() => backend.validatePaths(["/home/../../etc/passwd"]), /directory traversal/);
		});

		it("rejects empty path", () => {
			const backend = new SandboxBackend({ provider: "e2b" });
			assert.throws(() => backend.validatePaths([""]), /non-empty string/);
		});
	});

	describe("execute", () => {
		it("throws on destroyed sandbox", async () => {
			const backend = new SandboxBackend({ provider: "e2b" });
			backend._destroyed = true;
			await assert.rejects(() => backend.execute("echo test"), /destroyed sandbox/);
		});

		it("validates command before execution", async () => {
			const backend = new SandboxBackend({ provider: "e2b" });
			await assert.rejects(() => backend.execute(""), /non-empty string/);
		});
	});

	describe("uploadFiles", () => {
		it("skips empty file array", async () => {
			const backend = new SandboxBackend({ provider: "e2b" });
			// Should not throw
			await backend.uploadFiles([]);
			await backend.uploadFiles(null);
		});

		it("validates paths", async () => {
			const backend = new SandboxBackend({ provider: "e2b" });
			await assert.rejects(
				() => backend.uploadFiles([{ path: "../etc/passwd", content: "x" }]),
				/directory traversal/,
			);
		});

		it("throws on destroyed sandbox", async () => {
			const backend = new SandboxBackend({ provider: "e2b" });
			backend._destroyed = true;
			await assert.rejects(
				() => backend.uploadFiles([{ path: "/tmp/f", content: "x" }]),
				/destroyed sandbox/,
			);
		});
	});

	describe("downloadFiles", () => {
		it("returns empty array for empty paths", async () => {
			const backend = new SandboxBackend({ provider: "e2b" });
			const result = await backend.downloadFiles([]);
			assert.deepStrictEqual(result, []);
		});

		it("throws on destroyed sandbox", async () => {
			const backend = new SandboxBackend({ provider: "e2b" });
			backend._destroyed = true;
			await assert.rejects(() => backend.downloadFiles(["/tmp/f"]), /destroyed sandbox/);
		});
	});

	describe("destroy", () => {
		it("is idempotent", async () => {
			const backend = new SandboxBackend({ provider: "e2b" });
			// Override _destroy to avoid abstract error
			backend._destroy = async () => {};
			await backend.destroy();
			await backend.destroy(); // second call should be no-op
			assert.strictEqual(backend.destroyed, true);
		});

		it("clears TTL timer", async () => {
			const backend = new SandboxBackend({ provider: "e2b", ttl: 1 });
			backend._destroy = async () => {};
			backend.startTtl();
			assert.ok(backend._ttlTimer);
			await backend.destroy();
			assert.strictEqual(backend._ttlTimer, null);
		});
	});

	describe("startTtl", () => {
		it("does not start timer when ttl is 0", () => {
			const backend = new SandboxBackend({ provider: "e2b", ttl: 0 });
			backend.startTtl();
			assert.strictEqual(backend._ttlTimer, null);
		});

		it("starts timer with positive ttl", () => {
			const backend = new SandboxBackend({ provider: "e2b", ttl: 60 });
			backend.startTtl();
			assert.ok(backend._ttlTimer);
			clearTimeout(backend._ttlTimer);
		});
	});
});

describe("createSandboxBackend", () => {
	it("throws for unsupported provider", async () => {
		await assert.rejects(
			() => createSandboxBackend({ provider: "unknown" }),
			/Unsupported sandbox provider/,
		);
	});

	it("lists supported providers", () => {
		assert.ok(SUPPORTED_PROVIDERS.includes("e2b"));
		assert.ok(SUPPORTED_PROVIDERS.includes("daytona"));
	});
});

describe("resolveSandboxBackend", () => {
	it("returns null when cloud sandbox is disabled", async () => {
		const result = await resolveSandboxBackend({ sandbox: { cloud: { enabled: false } } });
		assert.strictEqual(result, null);
	});

	it("returns null when cloud config is absent", async () => {
		const result = await resolveSandboxBackend({ sandbox: {} });
		assert.strictEqual(result, null);
	});

	it("returns null when config is null", async () => {
		const result = await resolveSandboxBackend(null);
		assert.strictEqual(result, null);
	});

	it("throws when enabled but no provider set", async () => {
		await assert.rejects(
			() => resolveSandboxBackend({ sandbox: { cloud: { enabled: true } } }),
			/no provider is configured/,
		);
	});
});

describe("CloudSandboxSchema", () => {
	it("parses with defaults", () => {
		const result = CloudSandboxSchema.parse({});
		assert.strictEqual(result.enabled, false);
		assert.strictEqual(result.ttl, 3600);
		assert.strictEqual(result.scope, "thread");
		assert.strictEqual(result.timeout, 120_000);
		assert.deepStrictEqual(result.env, {});
	});

	it("parses a full config", () => {
		const result = CloudSandboxSchema.parse({
			enabled: true,
			provider: "e2b",
			ttl: 7200,
			scope: "assistant",
			env: { NODE_ENV: "production" },
			template: "code-interpreter-v2",
			timeout: 300_000,
		});
		assert.strictEqual(result.enabled, true);
		assert.strictEqual(result.provider, "e2b");
		assert.strictEqual(result.ttl, 7200);
		assert.strictEqual(result.scope, "assistant");
		assert.deepStrictEqual(result.env, { NODE_ENV: "production" });
		assert.strictEqual(result.template, "code-interpreter-v2");
		assert.strictEqual(result.timeout, 300_000);
	});

	it("rejects invalid provider", () => {
		assert.throws(
			() => CloudSandboxSchema.parse({ enabled: true, provider: "invalid" }),
			(err) => err.issues?.some((i) => i.path.includes("provider")) ?? true,
		);
	});

	it("rejects invalid scope", () => {
		assert.throws(
			() => CloudSandboxSchema.parse({ scope: "invalid" }),
			(err) => err.issues?.some((i) => i.path.includes("scope")) ?? true,
		);
	});

	it("rejects negative ttl", () => {
		assert.throws(
			() => CloudSandboxSchema.parse({ ttl: -1 }),
			(err) => err.issues?.some((i) => i.path.includes("ttl")) ?? true,
		);
	});

	it("exports correct provider list", () => {
		assert.deepStrictEqual(CLOUD_SANDBOX_PROVIDERS, [
			"e2b",
			"daytona",
			"modal",
			"runloop",
			"deno",
			"agentcore",
		]);
	});

	it("exports correct scope list", () => {
		assert.deepStrictEqual(CLOUD_SANDBOX_SCOPES, ["thread", "assistant", "static"]);
	});
});

describe("E2BBackend", () => {
	it("requires API key", async () => {
		const { E2BBackend } = await import("../../../src/sandbox/providers/e2b.js");
		const backend = new E2BBackend({ provider: "e2b" });
		// Ensure no env var is set for this test
		const savedKey = process.env.E2B_API_KEY;
		delete process.env.E2B_API_KEY;
		try {
			await assert.rejects(() => backend.create(), /E2B API key required/);
		} finally {
			if (savedKey) process.env.E2B_API_KEY = savedKey;
		}
	});

	it("accepts API key from config", async () => {
		const { E2BBackend } = await import("../../../src/sandbox/providers/e2b.js");
		const backend = new E2BBackend({ provider: "e2b", apiKey: "test-key" });
		assert.strictEqual(backend._apiKey, "test-key");
	});
});

describe("DaytonaBackend", () => {
	it("requires API key", async () => {
		const { DaytonaBackend } = await import("../../../src/sandbox/providers/daytona.js");
		const backend = new DaytonaBackend({ provider: "daytona" });
		const savedKey = process.env.DAYTONA_API_KEY;
		delete process.env.DAYTONA_API_KEY;
		try {
			await assert.rejects(() => backend.create(), /Daytona API key required/);
		} finally {
			if (savedKey) process.env.DAYTONA_API_KEY = savedKey;
		}
	});

	it("accepts API key from config", async () => {
		const { DaytonaBackend } = await import("../../../src/sandbox/providers/daytona.js");
		const backend = new DaytonaBackend({ provider: "daytona", apiKey: "test-key" });
		assert.strictEqual(backend._apiKey, "test-key");
	});
});
