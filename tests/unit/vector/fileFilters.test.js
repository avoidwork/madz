import { describe, it, mock } from "node:test";
import assert from "node:assert";
import { logger } from "../../../src/shared/logger.js";

/**
 * Tests that the fileFilters warn/debug helpers route through the structured
 * logger rather than writing raw text to stderr.
 */
describe("fileFilters logging helpers", () => {
	it("warn routes through logger.warn", async () => {
		const warnMock = mock.method(logger, "warn", () => {});
		try {
			const { warn } = await import("../../../src/vector/fileFilters.js");
			warn("some warning");
			assert.ok(warnMock.mock.calls.length >= 1, "expected logger.warn to be called");
			assert.strictEqual(warnMock.mock.calls[0].arguments[0], "some warning");
		} finally {
			warnMock.mock.restore();
		}
	});

	it("debug routes through logger.debug when DEBUG includes vector", async () => {
		const debugMock = mock.method(logger, "debug", () => {});
		const prevDebug = process.env.DEBUG;
		try {
			process.env.DEBUG = "vector";
			const { debug } = await import("../../../src/vector/fileFilters.js");
			debug("some debug");
			assert.ok(debugMock.mock.calls.length >= 1, "expected logger.debug to be called");
			assert.strictEqual(debugMock.mock.calls[0].arguments[0], "some debug");
		} finally {
			debugMock.mock.restore();
			if (prevDebug === undefined) {
				delete process.env.DEBUG;
			} else {
				process.env.DEBUG = prevDebug;
			}
		}
	});

	it("debug does not call logger.debug when DEBUG excludes vector", async () => {
		const debugMock = mock.method(logger, "debug", () => {});
		const prevDebug = process.env.DEBUG;
		try {
			process.env.DEBUG = "other";
			const { debug } = await import("../../../src/vector/fileFilters.js");
			debug("some debug");
			assert.strictEqual(debugMock.mock.calls.length, 0, "expected no logger.debug call");
		} finally {
			debugMock.mock.restore();
			if (prevDebug === undefined) {
				delete process.env.DEBUG;
			} else {
				process.env.DEBUG = prevDebug;
			}
		}
	});
});
