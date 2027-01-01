/**
 * Tests for the StreamBuffer ring buffer.
 * @see {@link src/run/buffer.js}
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { StreamBuffer } from "../../../src/run/buffer.js";

describe("StreamBuffer", () => {
  describe("push and retrieve", () => {
    it("assigns monotonically increasing sequence numbers", () => {
      const buf = new StreamBuffer({ capacity: 10 });
      const seq1 = buf.push({ type: "message", text: "a" });
      const seq2 = buf.push({ type: "message", text: "b" });
      const seq3 = buf.push({ type: "message", text: "c" });

      assert.strictEqual(seq1, 1);
      assert.strictEqual(seq2, 2);
      assert.strictEqual(seq3, 3);
    });

    it("retrieves events from a given position", () => {
      const buf = new StreamBuffer({ capacity: 10 });
      buf.push({ type: "a" });
      buf.push({ type: "b" });
      buf.push({ type: "c" });

      const { gap, events } = buf.getEvents(1);
      assert.strictEqual(gap, false);
      assert.strictEqual(events.length, 2);
      assert.strictEqual(events[0].seq, 2);
      assert.strictEqual(events[1].seq, 3);
    });

    it("returns all events when fromSeq is 0", () => {
      const buf = new StreamBuffer({ capacity: 10 });
      buf.push({ type: "a" });
      buf.push({ type: "b" });

      const { gap, events } = buf.getEvents(0);
      assert.strictEqual(gap, false);
      assert.strictEqual(events.length, 2);
    });

    it("returns empty events for empty buffer", () => {
      const buf = new StreamBuffer({ capacity: 10 });
      const { gap, events } = buf.getEvents(0);
      assert.strictEqual(gap, false);
      assert.strictEqual(events.length, 0);
    });
  });

  describe("ring eviction", () => {
    it("evicts oldest events when at capacity", () => {
      const buf = new StreamBuffer({ capacity: 3 });
      buf.push({ type: "a" }); // seq 1
      buf.push({ type: "b" }); // seq 2
      buf.push({ type: "c" }); // seq 3
      buf.push({ type: "d" }); // seq 4, evicts seq 1

      assert.strictEqual(buf.getEventCount(), 3);
      assert.strictEqual(buf.getLatestSeq(), 4);
      assert.strictEqual(buf.getOldestSeq(), 2);
    });

    it("reports gap when requested position is before buffer start", () => {
      const buf = new StreamBuffer({ capacity: 3 });
      buf.push({ type: "a" }); // seq 1
      buf.push({ type: "b" }); // seq 2
      buf.push({ type: "c" }); // seq 3
      buf.push({ type: "d" }); // seq 4, evicts seq 1

      // Request from seq 0, but oldest is seq 2 → gap
      const { gap, events } = buf.getEvents(0);
      assert.strictEqual(gap, true);
      assert.strictEqual(events.length, 3);
    });

    it("does not report gap when position is within buffer", () => {
      const buf = new StreamBuffer({ capacity: 5 });
      buf.push({ type: "a" }); // seq 1
      buf.push({ type: "b" }); // seq 2
      buf.push({ type: "c" }); // seq 3

      // Request from seq 1, oldest is seq 1 → no gap
      const { gap, events } = buf.getEvents(1);
      assert.strictEqual(gap, false);
      assert.strictEqual(events.length, 2);
    });
  });

  describe("capacity and metadata", () => {
    it("uses default capacity of 1000", () => {
      const buf = new StreamBuffer();
      assert.strictEqual(buf.getCapacity(), 1000);
    });

    it("uses custom capacity", () => {
      const buf = new StreamBuffer({ capacity: 50 });
      assert.strictEqual(buf.getCapacity(), 50);
    });

    it("reports latest sequence number", () => {
      const buf = new StreamBuffer({ capacity: 10 });
      assert.strictEqual(buf.getLatestSeq(), 0);
      buf.push({});
      buf.push({});
      assert.strictEqual(buf.getLatestSeq(), 2);
    });

    it("reports event count", () => {
      const buf = new StreamBuffer({ capacity: 10 });
      assert.strictEqual(buf.getEventCount(), 0);
      buf.push({});
      assert.strictEqual(buf.getEventCount(), 1);
    });
  });
});