import { logger } from "../shared/logger.js";

/**
 * Built-in renderer: joins array items with newlines, or coerces to string.
 * @param {unknown} value - The channel value
 * @returns {string} Rendered text
 */
function renderList(value) {
	if (Array.isArray(value)) return value.join("\n");
	return String(value ?? "");
}

/**
 * Built-in renderer: formats a number as a percentage meter bar.
 * @param {unknown} value - A number between 0 and 100
 * @returns {string} A meter bar like "████░░░░░░ 40%"
 */
function renderMeter(value) {
	const num = Number(value);
	if (Number.isNaN(num)) return String(value ?? "");
	const clamped = Math.max(0, Math.min(100, Math.round(num)));
	const filled = Math.round(clamped / 10);
	const bar = "█".repeat(filled) + "░".repeat(10 - filled);
	return `${bar} ${clamped}%`;
}

/**
 * Built-in renderer: JSON serialization.
 * @param {unknown} value - Any serializable value
 * @returns {string} JSON string
 */
function renderJson(value) {
	try {
		return JSON.stringify(value, null, 2);
	} catch {
		return String(value ?? "");
	}
}

/**
 * Built-in renderer: plain text coercion.
 * @param {unknown} value - Any value
 * @returns {string} String representation
 */
function renderText(value) {
	return String(value ?? "");
}

const BUILT_IN_RENDERERS = Object.freeze({
	list: renderList,
	meter: renderMeter,
	json: renderJson,
	text: renderText,
});

/**
 * Registry of TUI state projections and their renderers.
 */
export class ProjectionRegistry {
	constructor() {
		/** @type {Map<string, Function>} */
		this.#renderers = new Map(Object.entries(BUILT_IN_RENDERERS));
		/** @type {Array<{ channel: string, renderer: string, position: string }>} */
		this.#projections = [];
	}

	#renderers;
	#projections;

	/**
	 * Register a custom renderer. Unknown names are accepted; the registry
	 * validates at projection registration time.
	 * @param {string} name - Renderer name
	 * @param {Function} fn - Render function (value) => string
	 */
	registerRenderer(name, fn) {
		if (typeof fn !== "function") {
			logger.warn(`[projections] Renderer "${name}": must be a function, skipped`);
			return;
		}
		this.#renderers.set(name, fn);
	}

	/**
	 * Register a projection. Skips with a warning if the renderer is unknown.
	 * @param {{ channel: string, renderer: string, position?: string }} projection
	 * @returns {boolean} Whether the projection was registered
	 */
	register(projection) {
		if (!this.#renderers.has(projection.renderer)) {
			logger.warn(
				`[projections] Unknown renderer "${projection.renderer}" for channel "${projection.channel}", skipped`,
			);
			return false;
		}
		this.#projections.push({
			channel: projection.channel,
			renderer: projection.renderer,
			position: projection.position || "right",
		});
		return true;
	}

	/**
	 * Get all registered projections.
	 * @returns {Array<{ channel: string, renderer: string, position: string }>}
	 */
	getProjections() {
		return [...this.#projections];
	}

	/**
	 * Render a channel's value using the projection's renderer.
	 * Returns empty string when the channel is absent from state.
	 * @param {string} channel - The state channel name
	 * @param {object} state - The current agent state
	 * @returns {string} Rendered output
	 */
	render(channel, state) {
		const value = state?.[channel];
		if (value === undefined) return "";
		// Find the first projection for this channel (or render with all).
		const projs = this.#projections.filter((p) => p.channel === channel);
		if (projs.length === 0) return "";
		const results = projs.map((p) => {
			const fn = this.#renderers.get(p.renderer);
			return fn ? fn(value) : "";
		});
		return results.join("\n");
	}
}
