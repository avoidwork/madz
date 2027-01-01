import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isTransientError } from "../../../../src/agent/middleware/errorClassifier.js";

describe("errorClassifier", () => {
	describe("isTransientError", () => {
		it("returns true for HTTP 429", () => {
			const err = new Error("Too Many Requests");
			err.status = 429;
			assert.equal(isTransientError(err), true);
		});

		it("returns true for HTTP 500", () => {
			const err = new Error("Internal Server Error");
			err.status = 500;
			assert.equal(isTransientError(err), true);
		});

		it("returns true for HTTP 502", () => {
			const err = new Error("Bad Gateway");
			err.status = 502;
			assert.equal(isTransientError(err), true);
		});

		it("returns true for HTTP 503", () => {
			const err = new Error("Service Unavailable");
			err.status = 503;
			assert.equal(isTransientError(err), true);
		});

		it("returns true for HTTP 599", () => {
			const err = new Error("Server Error");
			err.status = 599;
			assert.equal(isTransientError(err), true);
		});

		it("returns false for HTTP 400", () => {
			const err = new Error("Bad Request");
			err.status = 400;
			assert.equal(isTransientError(err), false);
		});

		it("returns false for HTTP 401", () => {
			const err = new Error("Unauthorized");
			err.status = 401;
			assert.equal(isTransientError(err), false);
		});

		it("returns false for HTTP 403", () => {
			const err = new Error("Forbidden");
			err.status = 403;
			assert.equal(isTransientError(err), false);
		});

		it("returns false for HTTP 404", () => {
			const err = new Error("Not Found");
			err.status = 404;
			assert.equal(isTransientError(err), false);
		});

		it("returns true for ECONNRESET", () => {
			const err = new Error("Connection reset");
			err.code = "ECONNRESET";
			assert.equal(isTransientError(err), true);
		});

		it("returns true for ETIMEDOUT", () => {
			const err = new Error("Connection timed out");
			err.code = "ETIMEDOUT";
			assert.equal(isTransientError(err), true);
		});

		it("returns true for ENOTFOUND", () => {
			const err = new Error("DNS lookup failed");
			err.code = "ENOTFOUND";
			assert.equal(isTransientError(err), true);
		});

		it("returns true for ECONNREFUSED", () => {
			const err = new Error("Connection refused");
			err.code = "ECONNREFUSED";
			assert.equal(isTransientError(err), true);
		});

		it("returns true for EPIPE", () => {
			const err = new Error("Broken pipe");
			err.code = "EPIPE";
			assert.equal(isTransientError(err), true);
		});

		it("returns true for EAI_AGAIN", () => {
			const err = new Error("DNS retry");
			err.code = "EAI_AGAIN";
			assert.equal(isTransientError(err), true);
		});

		it("returns false for generic errors", () => {
			const err = new Error("Some error");
			assert.equal(isTransientError(err), false);
		});

		it("returns false for null/undefined", () => {
			assert.equal(isTransientError(null), false);
			assert.equal(isTransientError(undefined), false);
		});

		it("checks nested response.status", () => {
			const err = new Error("API error");
			err.response = { status: 503 };
			assert.equal(isTransientError(err), true);
		});

		it("checks nested cause.code", () => {
			const err = new Error("Wrapper");
			err.cause = { code: "ECONNRESET" };
			assert.equal(isTransientError(err), true);
		});

		it("returns false for non-transient error code", () => {
			const err = new Error("File error");
			err.code = "ENOENT";
			assert.equal(isTransientError(err), false);
		});

		it("returns true for socket-level system errors", () => {
			const err = new Error("Socket error");
			err.type = "system";
			err.syscall = "write";
			assert.equal(isTransientError(err), true);
		});

		it("checks statusCode field", () => {
			const err = new Error("Rate limited");
			err.statusCode = 429;
			assert.equal(isTransientError(err), true);
		});
	});
});
