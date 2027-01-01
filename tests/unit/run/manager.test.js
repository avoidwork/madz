/**
 * Tests for the RunManager.
 * @see {@link src/run/manager.js}
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { RunManager, RunStatus } from "../../../src/run/manager.js";

describe("RunManager", () => {
  describe("startRun", () => {
    it("creates a run with pending status then transitions to running", async () => {
      const mgr = new RunManager();
      let resolveExecution;
      const execute = () => new Promise((r) => { resolveExecution = r; });

      const { runId, threadId } = mgr.startRun("thread-1", { input: "test" }, { execute });

      assert.ok(runId);
      assert.strictEqual(threadId, "thread-1");

      const state = mgr.getRun(runId);
      assert.ok(state);
      // Should be running (execution started synchronously)
      assert.strictEqual(state.status, RunStatus.RUNNING);
      assert.strictEqual(state.threadId, "thread-1");

      // Complete the execution
      resolveExecution();
      await new Promise((r) => setTimeout(r, 10));

      assert.strictEqual(mgr.getRun(runId).status, RunStatus.COMPLETED);
    });

    it("transitions to failed on execution error", async () => {
      const mgr = new RunManager();
      const execute = () => Promise.reject(new Error("test error"));

      const { runId } = mgr.startRun("thread-2", {}, { execute });
      await new Promise((r) => setTimeout(r, 10));

      const state = mgr.getRun(runId);
      assert.strictEqual(state.status, RunStatus.FAILED);
      assert.ok(state.error);
      assert.strictEqual(state.error.message, "test error");
    });
  });

  describe("getRun", () => {
    it("returns undefined for unknown run", () => {
      const mgr = new RunManager();
      assert.strictEqual(mgr.getRun("nonexistent"), undefined);
    });
  });

  describe("cancelRun", () => {
    it("cancels a running run", async () => {
      const mgr = new RunManager();
      let resolveExecution;
      const execute = () => new Promise((r) => { resolveExecution = r; });

      const { runId } = mgr.startRun("thread-3", {}, { execute });
      const result = mgr.cancelRun(runId);

      assert.strictEqual(result, true);
      assert.strictEqual(mgr.getRun(runId).status, RunStatus.CANCELLED);

      resolveExecution();
      await new Promise((r) => setTimeout(r, 10));
    });

    it("returns false for unknown run", () => {
      const mgr = new RunManager();
      assert.strictEqual(mgr.cancelRun("nonexistent"), false);
    });

    it("returns false for completed run", async () => {
      const mgr = new RunManager();
      const execute = () => Promise.resolve();

      const { runId } = mgr.startRun("thread-4", {}, { execute });
      await new Promise((r) => setTimeout(r, 10));

      assert.strictEqual(mgr.cancelRun(runId), false);
    });
  });

  describe("listRuns", () => {
    it("lists all runs", async () => {
      const mgr = new RunManager();
      const execute = () => Promise.resolve();

      mgr.startRun("t1", {}, { execute });
      mgr.startRun("t2", {}, { execute });
      await new Promise((r) => setTimeout(r, 10));

      const runs = mgr.listRuns();
      assert.strictEqual(runs.length, 2);
    });

    it("filters by status", async () => {
      const mgr = new RunManager();
      const execute = () => Promise.resolve();

      mgr.startRun("t1", {}, { execute });
      await new Promise((r) => setTimeout(r, 10));

      const completed = mgr.listRuns({ status: RunStatus.COMPLETED });
      assert.strictEqual(completed.length, 1);

      const failed = mgr.listRuns({ status: RunStatus.FAILED });
      assert.strictEqual(failed.length, 0);
    });
  });

  describe("eviction", () => {
    it("evicts completed runs older than retention", async () => {
      const mgr = new RunManager({ retentionMs: 0 });
      const execute = () => Promise.resolve();

      const { runId } = mgr.startRun("t1", {}, { execute });
      await new Promise((r) => setTimeout(r, 10));

      mgr.evict();
      assert.strictEqual(mgr.getRun(runId), undefined);
    });
  });
});