import { randomBytes, createHash } from "node:crypto";

const DEFAULT_TOKEN_TTL_MS = 30 * 1000; // 30 seconds
const DEFAULT_MAX_ATTEMPTS = 5;
const DEFAULT_BASE_DELAY_MS = 1000;

/**
 * Manages reconnection tokens and backoff computation.
 *
 * Tokens are short-lived, scoped to a specific run, and single-use.
 * Backoff uses exponential increase with random jitter.
 */
export class ReconnectHandler {
  /** @type {Map<string, {runId: string, expiresAt: number, used: boolean}>} */
  #tokens;
  /** @type {number} */
  #tokenTtlMs;
  /** @type {number} */
  #maxAttempts;
  /** @type {number} */
  #baseDelayMs;

  /**
   * Create a ReconnectHandler.
   * @param {Object} [options] - Handler options
   * @param {number} [options.tokenTtlMs=30000] - Token TTL in milliseconds
   * @param {number} [options.maxAttempts=5] - Maximum reconnection attempts
   * @param {number} [options.baseDelayMs=1000] - Base delay for backoff
   */
  constructor(options = {}) {
    this.#tokens = new Map();
    this.#tokenTtlMs = options.tokenTtlMs ?? DEFAULT_TOKEN_TTL_MS;
    this.#maxAttempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
    this.#baseDelayMs = options.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;
  }

  /**
   * Generate a reconnection token scoped to a specific run.
   * @param {string} runId - The run this token is scoped to
   * @returns {{token: string, expiresAt: number}} The raw token and its expiry
   */
  generateToken(runId) {
    const raw = randomBytes(32).toString("hex");
    const expiresAt = Date.now() + this.#tokenTtlMs;
    const hash = this.#hashToken(raw);

    this.#tokens.set(hash, { runId, expiresAt, used: false });

    return { token: raw, expiresAt };
  }

  /**
   * Validate a reconnection token.
   * @param {string} token - The raw token presented by the client
   * @param {string} runId - The run the client is trying to reconnect to
   * @returns {{valid: boolean, reason?: string}} Validation result
   */
  validateToken(token, runId) {
    const hash = this.#hashToken(token);
    const entry = this.#tokens.get(hash);

    if (!entry) {
      return { valid: false, reason: "token_not_found" };
    }

    if (entry.used) {
      return { valid: false, reason: "token_already_used" };
    }

    if (Date.now() > entry.expiresAt) {
      this.#tokens.delete(hash);
      return { valid: false, reason: "token_expired" };
    }

    if (entry.runId !== runId) {
      return { valid: false, reason: "token_scope_mismatch" };
    }

    // Mark as used (single-use)
    entry.used = true;

    return { valid: true };
  }

  /**
   * Compute the backoff delay for a given attempt.
   * @param {number} attempt - The attempt number (0-indexed)
   * @param {number} [baseDelay] - Override base delay
   * @returns {number} Delay in milliseconds
   */
  computeBackoff(attempt, baseDelay) {
    const base = baseDelay ?? this.#baseDelayMs;
    const exponential = base * Math.pow(2, attempt);
    const jitter = Math.random() * base * 0.5;
    return Math.round(exponential + jitter);
  }

  /**
   * Get the maximum number of reconnection attempts.
   * @returns {number}
   */
  getMaxAttempts() {
    return this.#maxAttempts;
  }

  /**
   * Get the base delay for backoff computation.
   * @returns {number}
   */
  getBaseDelay() {
    return this.#baseDelayMs;
  }

  /**
   * Hash a token for storage (prevents leakage from memory dumps).
   * @param {string} token - The raw token
   * @returns {string} SHA-256 hash
   */
  #hashToken(token) {
    return createHash("sha256").update(token).digest("hex");
  }
}