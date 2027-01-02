import { describe, it } from "node:test";
import assert from "node:assert";
import { VectorConfigSchema } from "../../../../src/config/schemas/vector.js";
import { DEFAULT_INCLUDE, DEFAULT_EXCLUDE } from "../../../../src/vector/fileFilters.js";

describe("VectorConfigSchema defaults", () => {
	it("defaults a project's include to the canonical DEFAULT_INCLUDE", () => {
		const result = VectorConfigSchema.parse({
			projects: { madz: { dbPath: "/tmp/test.db" } },
		});
		assert.deepStrictEqual(result.projects.madz.include, DEFAULT_INCLUDE);
	});

	it("defaults a project's exclude to the canonical DEFAULT_EXCLUDE", () => {
		const result = VectorConfigSchema.parse({
			projects: { madz: { dbPath: "/tmp/test.db" } },
		});
		assert.deepStrictEqual(result.projects.madz.exclude, DEFAULT_EXCLUDE);
	});

	it("preserves explicit include/exclude overrides", () => {
		const result = VectorConfigSchema.parse({
			projects: {
				madz: {
					dbPath: "/tmp/test.db",
					include: ["custom/**/*.js"],
					exclude: ["custom-exclude/**"],
				},
			},
		});
		assert.deepStrictEqual(result.projects.madz.include, ["custom/**/*.js"]);
		assert.deepStrictEqual(result.projects.madz.exclude, ["custom-exclude/**"]);
	});

	it("defaults autoIndexOnSelect to false", () => {
		const result = VectorConfigSchema.parse({});
		assert.strictEqual(result.autoIndexOnSelect, false);
	});

	it("honors an explicit autoIndexOnSelect override", () => {
		const result = VectorConfigSchema.parse({ autoIndexOnSelect: true });
		assert.strictEqual(result.autoIndexOnSelect, true);
	});
});
