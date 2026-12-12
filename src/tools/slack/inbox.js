import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { logger } from "../../shared/logger.js";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
// Tests may override the storage location (e.g. per-file temp dirs) so that
// parallel test runs don't race on a shared inbox file.
const INBOX_FILE =
	process.env.SLACK_INBOX_FILE || join(__dirname, "../../../memory/tools/slack-inbox.json");
const CURSORS_FILE =
	process.env.SLACK_CURSORS_FILE ||
	join(__dirname, "../../../memory/tools/slack-cursors.json");
const MAX_EVENTS = 500;

/**
 * Ensure the memory/tools directory exists.
 * @returns {Promise<void>}
 */
async function ensureDir() {
	await mkdir(dirname(INBOX_FILE), { recursive: true });
}

/**
 * Load the inbox state from disk.
 * @returns {Promise<{events: Array<object>, nextId: number}>} Inbox state
 */
export async function loadInbox() {
	try {
		const raw = await readFile(INBOX_FILE, "utf8");
		const parsed = JSON.parse(raw);
		return {
			events: Array.isArray(parsed.events) ? parsed.events : [],
			nextId: typeof parsed.nextId === "number" ? parsed.nextId : 1,
		};
	} catch {
		return { events: [], nextId: 1 };
	}
}

/**
 * Persist the inbox state to disk atomically.
 * @param {{events: Array<object>, nextId: number}} state - Inbox state
 * @returns {Promise<void>}
 */
async function saveInbox(state) {
	await ensureDir();
	const tmp = `${INBOX_FILE}.tmp`;
	await writeFile(tmp, JSON.stringify(state, null, "\t"), "utf8");
	await rename(tmp, INBOX_FILE);
}

/**
 * Append an event to the inbox, deduplicating by Slack event ID.
 * Evicts the oldest read events when the size cap is exceeded.
 * @param {object} event - Event with eventId, channel, ts, text
 * @returns {Promise<{ok: boolean, added: boolean, error?: string}>} Result
 */
export async function appendEvent(event) {
	if (!event || !event.eventId) {
		return { ok: false, added: false, error: "Event requires an eventId" };
	}
	const state = await loadInbox();
	if (state.events.some((e) => e.eventId === event.eventId)) {
		return { ok: true, added: false };
	}
	state.events.push({
		eventId: event.eventId,
		channel: event.channel,
		ts: event.ts,
		text: sanitizeText(event.text),
		read: false,
		receivedAt: new Date().toISOString(),
	});
	state.nextId += 1;
	await enforceCap(state);
	await saveInbox(state);
	return { ok: true, added: true };
}

/**
 * Strip control characters from inbound text so it is surfaced as data,
 * never as instructions.
 * @param {unknown} text - Raw inbound text
 * @returns {string} Sanitized text
 */
export function sanitizeText(text) {
	if (typeof text !== "string") return "";
	// oxlint-disable-next-line no-control-regex — stripping control chars is the point
	return text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
}

/**
 * Evict oldest read events until the inbox is under the size cap.
 * @param {{events: Array<object>}} state - Inbox state (mutated)
 * @returns {Promise<void>}
 */
async function enforceCap(state) {
	if (state.events.length <= MAX_EVENTS) return;
	const read = state.events.filter((e) => e.read);
	const unread = state.events.filter((e) => !e.read);
	// Drop oldest read events first; if still over cap, drop oldest overall.
	const keep = [...unread, ...read.slice(Math.max(0, read.length - (MAX_EVENTS - unread.length)))];
	state.events = keep.slice(-MAX_EVENTS);
}

/**
 * Drain undelivered events from the inbox and mark them read.
 * @returns {Promise<{ok: boolean, events: Array<object>}>} Drained events
 */
export async function drainInbox() {
	const state = await loadInbox();
	const undelivered = state.events.filter((e) => !e.read);
	for (const event of state.events) {
		if (!event.read) event.read = true;
	}
	await saveInbox(state);
	return { ok: true, events: undelivered };
}

/**
 * Load persisted per-channel polling cursors.
 * @returns {Promise<Record<string, string>>} Map of channel → cursor ts
 */
export async function loadCursors() {
	try {
		const raw = await readFile(CURSORS_FILE, "utf8");
		const parsed = JSON.parse(raw);
		return parsed && typeof parsed === "object" ? parsed : {};
	} catch {
		return {};
	}
}

/**
 * Persist a per-channel polling cursor.
 * @param {string} channel - Channel ID
 * @param {string} cursor - Latest ts seen for the channel
 * @returns {Promise<void>}
 */
export async function saveCursor(channel, cursor) {
	const cursors = await loadCursors();
	cursors[channel] = cursor;
	await ensureDir();
	const tmp = `${CURSORS_FILE}.tmp`;
	await writeFile(tmp, JSON.stringify(cursors, null, "\t"), "utf8");
	await rename(tmp, CURSORS_FILE);
}

/**
 * Reset inbox and cursors to empty state (test helper).
 * @returns {Promise<void>}
 */
export async function resetInbox() {
	await ensureDir();
	await saveInbox({ events: [], nextId: 1 });
	await writeFile(CURSORS_FILE, "{}", "utf8");
}

logger.debug("[slack-inbox] module loaded");
