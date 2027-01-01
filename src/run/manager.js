import { randomUUID } from "node:crypto";
import { StreamBuffer } from "./buffer.js";

/**
 * Run status constants.
 * @type {{PENDING: string, RUNNING: string, COMPLETED: string, FAILED: string, CANCELLED: string}}
 */
export const RunStatus = Object.freeze({
  PENDING: "pending",
  RUNNING: "running",
  COMPLETED: "completed",
  FAILED: "failed",
  CANCELLED: "cancelled",
});

const DEFAULT_BUFFER_CAPACITY = 1000;
const DEFAULT_RETENTION_MS = 60 * 60 * 1000; // 1 hour

/**
 * Manages the lifecycle of agent runs as background tasks.
 *
 * Runs execute independently of client connections. Each run is tracked
 * with its status, associated thread, event buffer, and observers.
 */
export class RunManager {
  /** @type {Map<string, RunState>} */
  #runs;
  /** @type {number} */
  #retentionMs;
  /** @type {number} */
  #bufferCapacity;
  /** @type {NodeJS.Timeout|null} */
  #evictionTimer;

  /**
   * Create a RunManager.
   * @param {Object} [options] - Manager options
   * @param {number} [options.retentionMs=3600000] - How long to retain completed runs
   * @param {number} [options.bufferCapacity=1000] - Default stream buffer capacity
   */
  constructor(options = {}) {
    this.#runs = new Map();
    this.#retentionMs = options.retentionMs ?? DEFAULT_RETENTION_MS;
    this.#bufferCapacity = options.bufferCapacity ?? DEFAULT_BUFFER_CAPACITY;
  }

  /**
   * Start a new run.
   * @param {string} threadId - The LangGraph thread ID
   * @param {unknown} input - The input to pass to the agent
   * @param {Object} [options] - Run options
   * @param {Function} [options.execute] - Custom execution function (for testing)
   * @returns {{runId: string, threadId: string}} The run identifier and thread
   */
  startRun(threadId, input, options = {}) {
    const runId = randomUUID();
    const now = new Date().toISOString();

    /** @type {RunState} */
    const state = {
      runId,
      threadId,
      status: RunStatus.PENDING,
      createdAt: now,
      updatedAt: now,
      buffer: new StreamBuffer({ capacity: this.#bufferCapacity }),
      observers: new Set(),
      abortController: new AbortController(),
      error: null,
    };

    this.#runs.set(runId, state);

    // Spawn background execution
    const executeFn = options.execute ?? defaultExecute;
    this.#executeBackground(runId, state, threadId, input, executeFn);

    return { runId, threadId };
  }

  /**
   * Get a run's state by ID.
   * @param {string} runId - The run identifier
   * @returns {RunState|undefined} The run state, or undefined if not found
   */
  getRun(runId) {
    return this.#runs.get(runId);
  }

  /**
   * Cancel a running run.
   * @param {string} runId - The run identifier
   * @returns {boolean} True if the run was found and cancellation initiated
   */
  cancelRun(runId) {
    const state = this.#runs.get(runId);
    if (!state) return false;
    if (state.status !== RunStatus.RUNNING && state.status !== RunStatus.PENDING) {
      return false;
    }
    state.abortController.abort();
    this.#transition(state, RunStatus.CANCELLED);
    return true;
  }

  /**
   * List runs, optionally filtered by status.
   * @param {Object} [filter] - Filter options
   * @param {string} [filter.status] - Filter by status
   * @returns {Array<RunState>} Matching runs
   */
  listRuns(filter = {}) {
    let runs = [...this.#runs.values()];
    if (filter.status) {
      runs = runs.filter((r) => r.status === filter.status);
    }
    return runs;
  }

  /**
   * Evict completed/failed/cancelled runs older than the retention period.
   */
  evict() {
    const now = Date.now();
    for (const [runId, state] of this.#runs) {
      if (
        state.status === RunStatus.COMPLETED ||
        state.status === RunStatus.FAILED ||
        state.status === RunStatus.CANCELLED
      ) {
        const elapsed = now - new Date(state.updatedAt).getTime();
        if (elapsed > this.#retentionMs) {
          this.#runs.delete(runId);
        }
      }
    }
  }

  /**
   * Start the periodic eviction timer.
   * @param {number} [intervalMs=60000] - Eviction check interval
   */
  startEviction(intervalMs = 60000) {
    this.#evictionTimer = setInterval(() => this.evict(), intervalMs);
    if (this.#evictionTimer.unref) {
      this.#evictionTimer.unref();
    }
  }

  /**
   * Stop the periodic eviction timer.
   */
  stopEviction() {
    if (this.#evictionTimer) {
      clearInterval(this.#evictionTimer);
      this.#evictionTimer = null;
    }
  }

  /**
   * Transition a run to a new status.
   * @param {RunState} state - The run state
   * @param {string} newStatus - The new status
   */
  #transition(state, newStatus) {
    state.status = newStatus;
    state.updatedAt = new Date().toISOString();
  }

  /**
   * Execute the run in the background.
   * @param {string} runId
   * @param {RunState} state
   * @param {string} threadId
   * @param {unknown} input
   * @param {Function} executeFn
   */
  async #executeBackground(runId, state, threadId, input, executeFn) {
    this.#transition(state, RunStatus.RUNNING);

    try {
      await executeFn({
        runId,
        threadId,
        input,
        buffer: state.buffer,
        signal: state.abortController.signal,
      });

      if (state.status === RunStatus.RUNNING) {
        this.#transition(state, RunStatus.COMPLETED);
      }
    } catch (err) {
      if (state.status !== RunStatus.CANCELLED) {
        state.error = err;
        this.#transition(state, RunStatus.FAILED);
      }
    }
  }
}

/**
 * Default execution function (placeholder for agent integration).
 * @param {Object} params - Execution parameters
 * @returns {Promise<void>}
 */
async function defaultExecute(params) {
  // This is a placeholder. The actual implementation will integrate with
  // the LangGraph agent stream. For now, it resolves immediately.
  void params;
}

/**
 * @typedef {Object} RunState
 * @property {string} runId - Unique run identifier
 * @property {string} threadId - Associated LangGraph thread ID
 * @property {string} status - Current run status
 * @property {string} createdAt - ISO 8601 creation timestamp
 * @property {string} updatedAt - ISO 8601 last update timestamp
 * @property {StreamBuffer} buffer - The run's event buffer
 * @property {Set<string>} observers - Connected observer IDs
 * @property {AbortController} abortController - Signal for cancellation
 * @property {Error|null} error - Error if the run failed
 */