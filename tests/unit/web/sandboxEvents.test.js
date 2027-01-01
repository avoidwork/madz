import { describe, it } from "node:test";
import assert from "node:assert";
import {
	sandboxBus,
	FILE_EVENTS,
	emitFileEvent,
	onFileEvent,
	offFileEvent,
} from "../../../src/web/sandboxEvents.js";

describe("sandboxEvents", () => {
	describe("FILE_EVENTS", () => {
		it("defines all event type constants", () => {
			assert.strictEqual(FILE_EVENTS.READ, "file:read");
			assert.strictEqual(FILE_EVENTS.WRITE, "file:write");
			assert.strictEqual(FILE_EVENTS.DELETE, "file:delete");
			assert.strictEqual(FILE_EVENTS.CREATE, "file:create");
		});

		it("is frozen (immutable)", () => {
			assert.ok(Object.isFrozen(FILE_EVENTS));
		});
	});

	describe("emitFileEvent", () => {
		it("emits an event with type, path, and timestamp", (_, done) => {
			const listener = (event) => {
				assert.strictEqual(event.type, FILE_EVENTS.WRITE);
				assert.strictEqual(event.path, "src/foo.js");
				assert.strictEqual(typeof event.timestamp, "number");
				sandboxBus.off(FILE_EVENTS.WRITE, listener);
				done();
			};
			sandboxBus.on(FILE_EVENTS.WRITE, listener);
			emitFileEvent(FILE_EVENTS.WRITE, "src/foo.js");
		});

		it("includes additional metadata", (_, done) => {
			const listener = (event) => {
				assert.strictEqual(event.size, 42);
				sandboxBus.off(FILE_EVENTS.READ, listener);
				done();
			};
			sandboxBus.on(FILE_EVENTS.READ, listener);
			emitFileEvent(FILE_EVENTS.READ, "src/bar.js", { size: 42 });
		});
	});

	describe("onFileEvent / offFileEvent", () => {
		it("registers and unregisters listeners", () => {
			let callCount = 0;
			const listener = () => {
				callCount++;
			};

			onFileEvent(FILE_EVENTS.CREATE, listener);
			emitFileEvent(FILE_EVENTS.CREATE, "test.js");
			assert.strictEqual(callCount, 1);

			offFileEvent(FILE_EVENTS.CREATE, listener);
			emitFileEvent(FILE_EVENTS.CREATE, "test.js");
			assert.strictEqual(callCount, 1);
		});
	});

	describe("sandboxBus", () => {
		it("is an EventEmitter instance", () => {
			assert.strictEqual(typeof sandboxBus.emit, "function");
			assert.strictEqual(typeof sandboxBus.on, "function");
			assert.strictEqual(typeof sandboxBus.off, "function");
		});

		it("supports multiple listeners for the same event", () => {
			let count = 0;
			const l1 = () => {
				count++;
			};
			const l2 = () => {
				count++;
			};

			onFileEvent(FILE_EVENTS.DELETE, l1);
			onFileEvent(FILE_EVENTS.DELETE, l2);
			emitFileEvent(FILE_EVENTS.DELETE, "x.js");
			assert.strictEqual(count, 2);

			offFileEvent(FILE_EVENTS.DELETE, l1);
			offFileEvent(FILE_EVENTS.DELETE, l2);
		});
	});
});
