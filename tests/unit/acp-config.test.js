import { describe, it } from "node:test";
import assert from "node:assert";
import { AcpSchema, AcpEditorSchema } from "../../src/config/schemas/acp.js";

describe("ACP Config Schema", () => {
	describe("AcpSchema", () => {
		it("provides correct defaults when parsed empty", () => {
			const config = AcpSchema.parse({});
			assert.strictEqual(config.enabled, false);
			assert.strictEqual(config.maxConcurrentRequests, 5);
			assert.strictEqual(config.requestTimeoutMs, 120000);
			assert.strictEqual(config.exposeSkills, true);
			assert.strictEqual(config.loadMemory, true);
			assert.strictEqual(config.exposeSlashCommands, true);
		});

		it("accepts partial overrides", () => {
			const config = AcpSchema.parse({ enabled: true, maxConcurrentRequests: 10 });
			assert.strictEqual(config.enabled, true);
			assert.strictEqual(config.maxConcurrentRequests, 10);
			// Defaults still apply
			assert.strictEqual(config.requestTimeoutMs, 120000);
		});

		it("rejects invalid maxConcurrentRequests", () => {
			assert.throws(() => AcpSchema.parse({ maxConcurrentRequests: -1 }));
			assert.throws(() => AcpSchema.parse({ maxConcurrentRequests: 0 }));
			assert.throws(() => AcpSchema.parse({ maxConcurrentRequests: 1.5 }));
		});

		it("rejects invalid requestTimeoutMs", () => {
			assert.throws(() => AcpSchema.parse({ requestTimeoutMs: -100 }));
			assert.throws(() => AcpSchema.parse({ requestTimeoutMs: 0 }));
		});
	});

	describe("AcpSchema transport settings", () => {
		it("defaults to stdio transport with loopback host and port 3900", () => {
			const config = AcpSchema.parse({});
			assert.strictEqual(config.transport, "stdio");
			assert.strictEqual(config.port, 3900);
			assert.strictEqual(config.host, "127.0.0.1");
			assert.deepStrictEqual(config.allowedOrigins, []);
			assert.deepStrictEqual(config.auth, {});
		});

		it("accepts http transport with port and host", () => {
			const config = AcpSchema.parse({ transport: "http", port: 4000, host: "0.0.0.0" });
			assert.strictEqual(config.transport, "http");
			assert.strictEqual(config.port, 4000);
			assert.strictEqual(config.host, "0.0.0.0");
		});

		it("rejects invalid transport values", () => {
			assert.throws(() => AcpSchema.parse({ transport: "tcp" }));
			assert.throws(() => AcpSchema.parse({ transport: "HTTP" }));
		});

		it("rejects out-of-range ports", () => {
			assert.throws(() => AcpSchema.parse({ port: 0 }));
			assert.throws(() => AcpSchema.parse({ port: 65536 }));
			assert.throws(() => AcpSchema.parse({ port: 1.5 }));
		});

		it("accepts port bounds 1 and 65535", () => {
			assert.strictEqual(AcpSchema.parse({ port: 1 }).port, 1);
			assert.strictEqual(AcpSchema.parse({ port: 65535 }).port, 65535);
		});

		it("accepts an origin allowlist", () => {
			const config = AcpSchema.parse({ allowedOrigins: ["http://localhost:3000"] });
			assert.deepStrictEqual(config.allowedOrigins, ["http://localhost:3000"]);
		});

		it("accepts auth credentials", () => {
			const config = AcpSchema.parse({
				auth: { apiKey: "secret", apiKeys: "u1:s3cret:admin", jwtSecret: "jwt" },
			});
			assert.strictEqual(config.auth.apiKey, "secret");
			assert.strictEqual(config.auth.apiKeys, "u1:s3cret:admin");
			assert.strictEqual(config.auth.jwtSecret, "jwt");
		});
	});

	describe("AcpEditorSchema", () => {
		it("provides correct defaults", () => {
			const editor = AcpEditorSchema.parse({});
			assert.strictEqual(editor.type, "");
			assert.strictEqual(editor.workspaceRoot, "");
			assert.strictEqual(editor.autoApprove, false);
		});

		it("accepts valid editor config", () => {
			const editor = AcpEditorSchema.parse({
				type: "zed",
				workspaceRoot: "/home/user/project",
				autoApprove: true,
			});
			assert.strictEqual(editor.type, "zed");
			assert.strictEqual(editor.workspaceRoot, "/home/user/project");
			assert.strictEqual(editor.autoApprove, true);
		});
	});

	describe("AcpSchema with editor", () => {
		it("includes editor defaults when explicitly parsed", () => {
			const config = AcpSchema.parse({ editor: {} });
			assert.strictEqual(config.editor.type, "");
			assert.strictEqual(config.editor.autoApprove, false);
		});

		it("accepts full editor configuration", () => {
			const config = AcpSchema.parse({
				enabled: true,
				editor: { type: "neovim", autoApprove: true },
			});
			assert.strictEqual(config.editor.type, "neovim");
			assert.strictEqual(config.editor.autoApprove, true);
		});
	});
});
