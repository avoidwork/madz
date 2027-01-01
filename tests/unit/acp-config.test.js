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

	describe("AcpSchema auth settings", () => {
		it("defaults auth to an empty object", () => {
			const config = AcpSchema.parse({});
			assert.deepStrictEqual(config.auth, {});
		});

		it("has no transport field — ACP is HTTP-only on the consolidated server", () => {
			const config = AcpSchema.parse({});
			assert.strictEqual(config.transport, undefined);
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
