import { EventEmitter } from "node:events";

/**
 * Event type constants for sandbox file operations.
 * @type {Readonly<Record<string, string>>}
 */
export const FILE_EVENTS = Object.freeze({
	READ: "file:read",
	WRITE: "file:write",
	DELETE: "file:delete",
	CREATE: "file:create",
});

/**
 * Shared event bus for sandbox file operations.
 * Decouples the file tool from WebSocket broadcasters and other consumers.
 * @type {EventEmitter}
 */
export const sandboxBus = new EventEmitter();

// Increase max listeners to accommodate multiple WebSocket clients
// and future consumers without triggering warnings.
sandboxBus.setMaxListeners(50);

/**
 * Emit a file operation event on the sandbox bus.
 * @param {string} type - One of FILE_EVENTS values.
 * @param {string} filePath - Relative path within the sandbox.
 * @param {Object} [meta] - Additional metadata (e.g., size, encoding).
 */
export function emitFileEvent(type, filePath, meta = {}) {
	sandboxBus.emit(type, {
		type,
		path: filePath,
		timestamp: Date.now(),
		...meta,
	});
}

/**
 * Subscribe to a file event type.
 * @param {string} type - One of FILE_EVENTS values.
 * @param {Function} listener - Callback receiving the event payload.
 * @returns {void}
 */
export function onFileEvent(type, listener) {
	sandboxBus.on(type, listener);
}

/**
 * Unsubscribe from a file event type.
 * @param {string} type - One of FILE_EVENTS values.
 * @param {Function} listener - The previously registered callback.
 * @returns {void}
 */
export function offFileEvent(type, listener) {
	sandboxBus.off(type, listener);
}
