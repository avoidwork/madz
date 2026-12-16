import { tool } from "@langchain/core/tools";
import { ReplSession, formatReplResult } from "@langchain/quickjs";
import { z } from "zod";

/**
 * Default per-call execution timeout in milliseconds.
 * Bounds guest JavaScript execution so a synchronous infinite loop cannot
 * block the event loop.
 */
export const DEFAULT_EXECUTION_TIMEOUT_MS = 5000;

/**
 * Default maximum characters retained from the interpreter output.
 * Caps the output/context returned to the model to prevent context blowup.
 */
export const DEFAULT_MAX_RESULT_CHARS = 4000;

/**
 * Zod schema for the `codeInterpreter` tool.
 *
 * A single flat object so the serialized JSON schema is a plain object rather
 * than a top-level `oneOf`. All input is validated here; `code` is required.
 *
 * @type {z.ZodObject<{code: z.ZodString, timeoutMs: z.ZodOptional<z.ZodNumber>, maxResultChars: z.ZodOptional<z.ZodNumber>}>}
 */
export const CodeInterpreterToolSchema = z.object({
	code: z.string().min(1).describe("JavaScript code to execute in the sandboxed runtime"),
	timeoutMs: z
		.number()
		.int()
		.positive()
		.max(60000)
		.optional()
		.describe("Per-call execution timeout in milliseconds (default 5000)"),
	maxResultChars: z
		.number()
		.int()
		.positive()
		.max(100000)
		.optional()
		.describe("Maximum characters retained from the interpreter output (default 4000)"),
});

/**
 * Cap a string to a maximum character count, appending a truncation marker.
 * @param {string} value - The string to cap
 * @param {number} maxChars - Maximum characters to retain
 * @returns {string} The capped string
 */
function capOutput(value, maxChars) {
	if (value.length <= maxChars) return value;
	return `${value.slice(0, maxChars)}...[truncated ${value.length - maxChars} chars]`;
}

/**
 * Execute agent-supplied JavaScript in a sandboxed, in-process QuickJS runtime.
 *
 * A `ReplSession` is created per invocation and disposed after use so the WASM
 * runtime is not leaked. The per-call execution timeout is passed to
 * `ReplSession.eval()`, and the output/context cap is enforced via the session's
 * `maxResultChars` option and `formatReplResult()`.
 *
 * @param {z.infer<typeof CodeInterpreterToolSchema>} input - The tool input
 * @param {object} [options] - Runtime options for test injection
 * @returns {Promise<{ok: boolean, output?: string, error?: string}>} Structured results
 */
export async function codeInterpreterImpl(input, options = {}) {
	const {
		code,
		timeoutMs = DEFAULT_EXECUTION_TIMEOUT_MS,
		maxResultChars = DEFAULT_MAX_RESULT_CHARS,
	} = input;

	const sessionId =
		options.sessionId || `codeInterpreter-${Date.now()}-${Math.random().toString(36).slice(2)}`;
	const session = new ReplSession(sessionId, {
		maxResultChars,
		captureConsole: true,
	});

	try {
		const result = await session.eval(code, timeoutMs);
		const output = capOutput(formatReplResult(result), maxResultChars);

		if (!result.ok) {
			return {
				ok: false,
				error: output || result.error?.message || "Code execution failed",
			};
		}

		return { ok: true, output };
	} catch (err) {
		return {
			ok: false,
			error: err?.message || "Code execution failed",
		};
	} finally {
		session.dispose();
	}
}

export const codeInterpreter = tool(codeInterpreterImpl, {
	name: "codeInterpreter",
	description:
		"Execute JavaScript in a sandboxed, in-process runtime (QuickJS). " +
		"Lets an agent write and run code in isolation, with a per-call execution timeout " +
		"and a bounded output/context cap. Distinct from the `code` tool, which is semantic " +
		"code search (vector).",
	schema: CodeInterpreterToolSchema,
});
