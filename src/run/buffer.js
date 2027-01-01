/**
 * Ring buffer for capturing stream events during client disconnection.
 *
 * Events are stored in a fixed-size circular array with monotonically
 * increasing sequence numbers. When the buffer is full, the oldest events
 * are evicted to make room for new ones.
 */

const DEFAULT_CAPACITY = 1000;

/**
 * A fixed-size ring buffer that stores stream events with sequence numbers.
 */
export class StreamBuffer {
  /** @type {number} */
  #capacity;
  /** @type {Array<{seq: number, event: unknown}>} */
  #events;
  /** @type {number} Write position (next slot to write) */
  #head;
  /** @type {number} Read position (oldest event) */
  #tail;
  /** @type {number} Count of events currently stored */
  #count;
  /** @type {number} The most recent sequence number assigned */
  #latestSeq;

  /**
   * Create a StreamBuffer.
   * @param {Object} [options] - Buffer options
   * @param {number} [options.capacity=1000] - Maximum number of events to retain
   */
  constructor(options = {}) {
    this.#capacity = options.capacity ?? DEFAULT_CAPACITY;
    this.#events = Array.from({ length: this.#capacity });
    this.#head = 0;
    this.#tail = 0;
    this.#count = 0;
    this.#latestSeq = 0;
  }

  /**
   * Push an event into the buffer with the next sequence number.
   * Evicts the oldest event if the buffer is at capacity.
   * @param {unknown} event - The stream event to buffer
   * @returns {number} The sequence number assigned to this event
   */
  push(event) {
    this.#latestSeq++;
    const entry = { seq: this.#latestSeq, event };
    this.#events[this.#head] = entry;
    this.#head = (this.#head + 1) % this.#capacity;

    if (this.#count < this.#capacity) {
      this.#count++;
    } else {
      // Evict oldest: advance tail
      this.#tail = (this.#tail + 1) % this.#capacity;
    }

    return this.#latestSeq;
  }

  /**
   * Retrieve all buffered events with sequence numbers greater than fromSeq.
   * If fromSeq is before the oldest buffered event, includes a gap marker.
   * @param {number} fromSeq - The last acknowledged sequence number
   * @returns {{gap: boolean, events: Array<{seq: number, event: unknown}>}}
   *   The replay result with gap indicator and events
   */
  getEvents(fromSeq) {
    const events = [];
    let hasGap = false;

    if (this.#count === 0) {
      return { gap: false, events };
    }

    // Determine the oldest sequence number in the buffer
    const oldestEntry = this.#events[this.#tail];
    const oldestSeq = oldestEntry.seq;

    // If fromSeq is before the oldest event, there's a gap
    if (fromSeq < oldestSeq - 1) {
      hasGap = true;
    }

    // Collect all events with seq > fromSeq
    for (let i = 0; i < this.#count; i++) {
      const idx = (this.#tail + i) % this.#capacity;
      const entry = this.#events[idx];
      if (entry.seq > fromSeq) {
        events.push(entry);
      }
    }

    return { gap: hasGap, events };
  }

  /**
   * Get the most recent sequence number.
   * @returns {number} The latest sequence number (0 if no events)
   */
  getLatestSeq() {
    return this.#latestSeq;
  }

  /**
   * Get the buffer capacity.
   * @returns {number} The maximum number of events the buffer can hold
   */
  getCapacity() {
    return this.#capacity;
  }

  /**
   * Get the current number of buffered events.
   * @returns {number} The count of events currently in the buffer
   */
  getEventCount() {
    return this.#count;
  }

  /**
   * Get the oldest sequence number in the buffer.
   * @returns {number} The oldest sequence number, or 0 if empty
   */
  getOldestSeq() {
    if (this.#count === 0) return 0;
    return this.#events[this.#tail].seq;
  }
}