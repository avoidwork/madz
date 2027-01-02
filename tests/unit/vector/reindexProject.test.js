import { describe, it } from "node:test";
import assert from "node:assert";
import { reindexActiveProject } from "../../../src/vector/reindexProject.js";

describe("reindexActiveProject", () => {
	it("returns a message when no active project is set", async () => {
		const result = await reindexActiveProject({ projectPath: "" });
		assert.strictEqual(result.ok, false);
		assert.ok(result.message.includes("No active project"));
	});

	it("returns a message when no vector projects are configured", async () => {
		const result = await reindexActiveProject({
			projectPath: "/app/projects/madz",
			vector: { projects: {} },
		});
		assert.strictEqual(result.ok, false);
		assert.ok(result.message.includes("No vector projects configured"));
	});

	it("returns a message when the project is not configured for indexing", async () => {
		const result = await reindexActiveProject({
			projectPath: "/app/projects/other",
			vector: {
				projects: {
					madz: { rootDir: "/app/projects/madz", dbPath: "/tmp/madz.db" },
				},
			},
		});
		assert.strictEqual(result.ok, false);
		assert.ok(result.message.includes("not configured for indexing"));
	});
});
