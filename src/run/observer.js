/**
 * Observer registry for multi-client read-only run observation.
 *
 * Manages fan-out of stream events to multiple connected observers
 * and enforces read-only constraints.
 */

/**
 * Registry that tracks observers per run and fans out events.
 */
export class ObserverRegistry {
  /** @type {Map<string, Map<string, {stream: WritableStream|Function, joinedAt: string}>>} */
  #observers;

  constructor() {
    this.#observers = new Map();
  }

  /**
   * Add an observer to a run.
   * @param {string} runId - The run to observe
   * @param {string} observerId - Unique observer identifier
   * @param {Function} writeFn - Function to write events to the observer
   * @returns {boolean} True if the observer was added
   */
  addObserver(runId, observerId, writeFn) {
    if (!this.#observers.has(runId)) {
      this.#observers.set(runId, new Map());
    }
    const runObservers = this.#observers.get(runId);
    runObservers.set(observerId, {
      stream: writeFn,
      joinedAt: new Date().toISOString(),
    });
    return true;
  }

  /**
   * Remove an observer from a run.
   * @param {string} runId - The run
   * @param {string} observerId - The observer to remove
   * @returns {boolean} True if the observer was removed
   */
  removeObserver(runId, observerId) {
    const runObservers = this.#observers.get(runId);
    if (!runObservers) return false;
    const removed = runObservers.delete(observerId);
    if (runObservers.size === 0) {
      this.#observers.delete(runId);
    }
    return removed;
  }

  /**
   * Fan out an event to all observers of a run.
   * @param {string} runId - The run
   * @param {unknown} event - The event to deliver
   */
  fanOut(runId, event) {
    const runObservers = this.#observers.get(runId);
    if (!runObservers) return;

    for (const [, observer] of runObservers) {
      try {
        observer.stream(event);
      } catch {
        // Observer write failure is non-fatal; the observer will
        // be cleaned up on disconnect.
      }
    }
  }

  /**
   * Get the number of observers for a run.
   * @param {string} runId - The run
   * @returns {number} Observer count
   */
  getObserverCount(runId) {
    const runObservers = this.#observers.get(runId);
    return runObservers ? runObservers.size : 0;
  }

  /**
   * Check if an observer is registered for a run.
   * @param {string} runId - The run
   * @param {string} observerId - The observer
   * @returns {boolean}
   */
  hasObserver(runId, observerId) {
    const runObservers = this.#observers.get(runId);
    return runObservers ? runObservers.has(observerId) : false;
  }

  /**
   * Get all observer IDs for a run.
   * @param {string} runId - The run
   * @returns {string[]} Observer IDs
   */
  getObserverIds(runId) {
    const runObservers = this.#observers.get(runId);
    if (!runObservers) return [];
    return [...runObservers.keys()];
  }
}