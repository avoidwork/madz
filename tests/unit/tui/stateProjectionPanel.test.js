import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { PANELS, getPanelOrder } from "../../../src/tui/panels.js";

describe("StateProjectionPanel integration", () => {
	it("PROJECTIONS is in the PANELS enum", () => {
		assert.equal(PANELS.PROJECTIONS, "projections");
	});

	it("PROJECTIONS appears in panel order", () => {
		const order = getPanelOrder();
		assert.ok(order.includes(PANELS.PROJECTIONS));
	});

	it("PROJECTIONS is between SUBAGENTS and SYSTEM", () => {
		const order = getPanelOrder();
		const subIdx = order.indexOf(PANELS.SUBAGENTS);
		const projIdx = order.indexOf(PANELS.PROJECTIONS);
		const sysIdx = order.indexOf(PANELS.SYSTEM);
		assert.ok(projIdx > subIdx);
		assert.ok(projIdx < sysIdx);
	});

	it("panel order has 10 entries", () => {
		const order = getPanelOrder();
		assert.equal(order.length, 10);
	});
});
