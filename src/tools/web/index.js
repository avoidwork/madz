/**
 * Web domain tool — dispatches on an `action` enum.
 * `search` queries a search backend; `browse` drives a headless browser.
 * @module tools/web
 */

import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { searchImpl } from "./search.js";
import { browserImpl } from "./browse.js";

export {
	searchImpl,
	searchSchema,
	searchWithTavily,
	searchWithExa,
	searchWithBrave,
	searchWithFirecrawl,
	detectSearchBackend,
} from "./search.js";
export { browserImpl as browseImpl } from "./browse.js";

// ---------------------------------------------------------------------------
// Action dispatch
// ---------------------------------------------------------------------------

/**
 * Valid actions for the web domain tool.
 * @type {string[]}
 */
export const WEB_ACTIONS = [
	"search",
	"navigate",
	"click",
	"type",
	"fill",
	"press",
	"screenshot",
	"extract",
	"waitFor",
	"evaluate",
	"close",
];

/**
 * Dispatch the `web` domain tool on its `action` field.
 * @param {object} input - Tool input with action and action-specific fields
 * @param {string} input.action - Action to perform: search or a browser action
 * @param {object} [options] - Runtime options
 * @returns {Promise<{ ok: boolean, error?: string }>} Structured result
 */
export async function webImpl(input, options = {}) {
	const { action } = input;

	if (!action || !WEB_ACTIONS.includes(action)) {
		return {
			ok: false,
			error: `Invalid action: ${action}. Must be one of: ${WEB_ACTIONS.join(", ")}`,
		};
	}

	if (action === "search") {
		return searchImpl(input, options);
	}
	return browserImpl(input, options);
}

// ---------------------------------------------------------------------------
// Zod schema
// ---------------------------------------------------------------------------

/**
 * Schema for the web domain tool.
 *
 * A single flat object with an `action` enum so the serialized JSON schema is
 * a plain object rather than a top-level `oneOf`. The `browse` action carries
 * its own schema (`browseSchema`); the fields below cover `search`.
 */
export const webSchema = z
	.object({
		action: z.enum(WEB_ACTIONS).describe("The web operation to perform"),
		query: z.string().optional().describe("Search query (search action)"),
		limit: z.number().optional().describe("Max results to return (search action)"),
		url: z.string().url().optional().describe("URL to navigate to"),
		selector: z.string().min(1).optional().describe("CSS selector of the element to interact with"),
		text: z.string().optional().describe("Text to type or enter"),
		key: z.string().min(1).optional().describe("Keyboard key to press (e.g. 'Enter', 'Tab')"),
		fullPage: z.boolean().optional().describe("Capture the full page (default: true)"),
		waitUntil: z
			.enum(["networkidle", "networkidle0", "networkidle2", "domcontentloaded", "load"])
			.optional()
			.describe("Page state to wait for when no selector is given (default: networkidle)"),
		fn: z.string().min(1).optional().describe("JavaScript expression to evaluate in page context"),
		sessionId: z.string().optional().describe("Session ID to reuse a persistent browser"),
		timeout: z.number().int().min(1000).optional().describe("Per-call timeout in milliseconds"),
	})
	.superRefine((data, ctx) => {
		const { action } = data;
		if (action === "search" && !data.query) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["query"],
				message: "query is required for the 'search' action",
			});
		}
	});

// ---------------------------------------------------------------------------
// LangChain Tool instance
// ---------------------------------------------------------------------------

/**
 * LangChain Tool instance for the web domain.
 */
export const web = tool(webImpl, {
	name: "web",
	description:
		"Web domain tool. Dispatches on an `action` enum: `search` (query a search backend — DuckDuckGo, Bing, SearXNG, Custom, Tavily, Exa, Brave, or Firecrawl) and `browse` (drive a real headless Chromium browser — click, type, fill, navigate, press keys, screenshot, extract DOM text, wait for selectors, and evaluate JavaScript in page context).",
	schema: webSchema,
});
