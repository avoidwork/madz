/**
 * Tests for the ObserverRegistry.
 * @see {@link src/run/observer.js}
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { ObserverRegistry } from "../../../src/run/observer.js";

describe("ObserverRegistry", () => {
  describe("addObserver", () => {
    it("adds an observer to a run", () => {
      const reg = new ObserverRegistry();
      const result = reg.addObserver("run-1", "obs-1", () => {});
      assert.strictEqual(result, true);
      assert.strictEqual(reg.getObserverCount("run-1"), 1);
    });

    it("tracks multiple observers per run", () => {
      const reg = new ObserverRegistry();
      reg.addObserver("run-1", "obs-1", () => {});
      reg.addObserver("run-1", "obs-2", () => {});
      assert.strictEqual(reg.getObserverCount("run-1"), 2);
    });
  });

  describe("removeObserver", () => {
    it("removes an observer", () => {
      const reg = new ObserverRegistry();
      reg.addObserver("run-1", "obs-1", () => {});
      const result = reg.removeObserver("run-1", "obs-1");
      assert.strictEqual(result, true);
      assert.strictEqual(reg.getObserverCount("run-1"), 0);
    });

    it("returns false for unknown observer", () => {
      const reg = new ObserverRegistry();
      const result = reg.removeObserver("run-1", "obs-1");
      assert.strictEqual(result, false);
    });

    it("cleans up empty run entries", () => {
      const reg = new ObserverRegistry();
      reg.addObserver("run-1", "obs-1", () => {});
      reg.removeObserver("run-1", "obs-1");
      assert.strictEqual(reg.getObserverCount("run-1"), 0);
      assert.deepStrictEqual(reg.getObserverIds("run-1"), []);
    });
  });

  describe("fanOut", () => {
    it("delivers events to all observers", () => {
      const reg = new ObserverRegistry();
      const received1 = [];
      const received2 = [];

      reg.addObserver("run-1", "obs-1", (e) => received1.push(e));
      reg.addObserver("run-1", "obs-2", (e) => received2.push(e));

      reg.fanOut("run-1", { type: "message", text: "hello" });

      assert.strictEqual(received1.length, 1);
      assert.strictEqual(received2.length, 1);
      assert.deepStrictEqual(received1[0], { type: "message", text: "hello" });
      assert.deepStrictEqual(received2[0], { type: "message", text: "hello" });
    });

    it("does not throw when observer write fails", () => {
      const reg = new ObserverRegistry();
      reg.addObserver("run-1", "obs-1", () => { throw new Error("write failed"); });
      reg.addObserver("run-1", "obs-2", () => {});

      // Should not throw
      reg.fanOut("run-1", { type: "test" });
    });

    it("does nothing for runs with no observers", () => {
      const reg = new ObserverRegistry();
      // Should not throw
      reg.fanOut("unknown-run", { type: "test" });
    });
  });

  describe("hasObserver", () => {
    it("returns true for registered observer", () => {
      const reg = new ObserverRegistry();
      reg.addObserver("run-1", "obs-1", () => {});
      assert.strictEqual(reg.hasObserver("run-1", "obs-1"), true);
    });

    it("returns false for unregistered observer", () => {
      const reg = new ObserverRegistry();
      assert.strictEqual(reg.hasObserver("run-1", "obs-1"), false);
    });
  });

  describe("getObserverIds", () => {
    it("returns all observer IDs for a run", () => {
      const reg = new ObserverRegistry();
      reg.addObserver("run-1", "obs-a", () => {});
      reg.addObserver("run-1", "obs-b", () => {});

      const ids = reg.getObserverIds("run-1");
      assert.strictEqual(ids.length, 2);
      assert.ok(ids.includes("obs-a"));
      assert.ok(ids.includes("obs-b"));
    });

    it("returns empty array for unknown run", () => {
      const reg = new ObserverRegistry();
      assert.deepStrictEqual(reg.getObserverIds("unknown"), []);
    });
  });
});