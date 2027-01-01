import { describe, it } from "node:test";
import assert from "node:assert";
import { ProjectionRegistry } from "../../../src/tui/projections.js";
import { TuiSchema, ProjectionSchema } from "../../../src/config/schemas/tui.js";

describe("ProjectionSchema", () => {
	it("parses a valid projection", () => {
		const result = ProjectionSchema.parse({
			channel: "subagents",
			renderer: "list",
		});
		assert.strictEqual(result.channel, "subagents");
		assert.strictEqual(result.renderer, "list");
		assert.strictEqual(result.position, "right");
	});

	it("rejects an empty channel", () => {
		assert.throws(() => ProjectionSchema.parse({ channel: "", renderer: "list" }));
	});

	it("rejects an empty renderer", () => {
		assert.throws(() => ProjectionSchema.parse({ channel: "x", renderer: "" }));
	});

	it("defaults position to right", () => {
		const result = ProjectionSchema.parse({ channel: "x", renderer: "text" });
		assert.strictEqual(result.position, "right");
	});
});

describe("TuiSchema projections", () => {
	it("defaults projections to an empty array", () => {
		const result = TuiSchema.parse({});
		assert.deepStrictEqual(result.projections, []);
	});

	it("parses valid projections", () => {
		const result = TuiSchema.parse({
			projections: [
				{ channel: "subagents", renderer: "list", position: "right" },
				{ channel: "tokens", renderer: "meter", position: "status" },
			],
		});
		assert.strictEqual(result.projections.length, 2);
	});
});

describe("ProjectionRegistry", () => {
	it("registers a valid projection", () => {
		const reg = new ProjectionRegistry();
		const ok = reg.register({ channel: "subagents", renderer: "list" });
		assert.strictEqual(ok, true);
		assert.strictEqual(reg.getProjections().length, 1);
	});

	it("skips unknown renderer with warning", () => {
		const reg = new ProjectionRegistry();
		const ok = reg.register({ channel: "x", renderer: "nonexistent" });
		assert.strictEqual(ok, false);
		assert.strictEqual(reg.getProjections().length, 0);
	});

	it("render returns empty for absent channel", () => {
		const reg = new ProjectionRegistry();
		reg.register({ channel: "missing", renderer: "text" });
		assert.strictEqual(reg.render("missing", {}), "");
	});

	it("list renderer joins arrays", () => {
		const reg = new ProjectionRegistry();
		reg.register({ channel: "items", renderer: "list" });
		const result = reg.render("items", { items: ["a", "b", "c"] });
		assert.strictEqual(result, "a\nb\nc");
	});

	it("meter renderer formats numbers", () => {
		const reg = new ProjectionRegistry();
		reg.register({ channel: "pct", renderer: "meter" });
		const result = reg.render("pct", { pct: 50 });
		assert.ok(result.includes("50%"));
		assert.ok(result.includes("█"));
	});

	it("json renderer serializes", () => {
		const reg = new ProjectionRegistry();
		reg.register({ channel: "data", renderer: "json" });
		const result = reg.render("data", { data: { key: "val" } });
		assert.strictEqual(result, JSON.stringify({ key: "val" }, null, 2));
	});

	it("text renderer coerces", () => {
		const reg = new ProjectionRegistry();
		reg.register({ channel: "msg", renderer: "text" });
		const result = reg.render("msg", { msg: 42 });
		assert.strictEqual(result, "42");
	});

	it("supports multiple projections on the same channel", () => {
		const reg = new ProjectionRegistry();
		reg.register({ channel: "data", renderer: "json" });
		reg.register({ channel: "data", renderer: "text" });
		const result = reg.render("data", { data: "hello" });
		assert.ok(result.includes("hello"));
	});

	it("registerRenderer accepts custom renderers", () => {
		const reg = new ProjectionRegistry();
		reg.registerRenderer("upper", (v) => String(v).toUpperCase());
		const ok = reg.register({ channel: "x", renderer: "upper" });
		assert.strictEqual(ok, true);
		assert.strictEqual(reg.render("x", { x: "hi" }), "HI");
	});

	it("registerRenderer skips non-function", () => {
		const reg = new ProjectionRegistry();
		reg.registerRenderer("bad", "not a function");
		const ok = reg.register({ channel: "x", renderer: "bad" });
		assert.strictEqual(ok, false);
	});
});
