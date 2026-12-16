import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { ReplSession } from "@langchain/quickjs";

/**
 * Default per-call execution timeout in milliseconds.
 * @type {number}
 */
export const DEFAULT_EXECUTION_TIMEOUT = 5000;

/**
 * Default maximum characters retained from console output and result.
 * @type {number}
 */
export const DEFAULT_MAX_RESULT_CHARS = 4000;

/**
 * Zod schema for the `codeInterpreter` tool.
 *
 * Validates the code string (required), the per-call execution timeout, the
 * output/context cap, and an optional session id for state persistence.
 *
 * @type {z.ZodObject<{code: z.ZodString, timeoutMs: z.ZodDefault<z.ZodOptional<z.ZodNumber>>, maxResultChars: z.ZodDefault<z.ZodOptional<z.ZodNumber>>, sessionId: z.ZodOptional<z.ZodString>}>}
 */
export const CodeInterpreterToolSchema = z.object({
	code: z
		.string()
		.min(1)
		.describe("JavaScript or TypeScript code to execute in the sandboxed runtime"),
	timeoutMs: z
		.number()
		.int()
		.positive()
		.default(DEFAULT_EXECUTION_TIMEOUT)
		.describe("Per-call execution timeout in milliseconds (default 5000)"),
	maxResultChars: z
		.number()
		.int()
		.positive()
		.default(DEFAULT_MAX_RESULT_CHARS)
		.describe("Maximum characters retained from console output and result (default 4000)"),
	sessionId: z
		.string()
		.optional()
		.describe("Optional session id for state persistence across calls"),
});

/**
 * Execute code in a sandboxed QuickJS WASM runtime.
 *
 * Uses `@langchain/quickjs` `ReplSession` to run the agent's code in isolation
 * with no host filesystem/network access. Enforces a per-call execution timeout
 * and an output/context cap. Returns a structured result, never throwing.
 *
 * @param {z.infer<typeof CodeInterpreterToolSchema>} input - The tool input
 * @returns {Promise<{ok: boolean, data?: unknown, error?: string}>} Structured result
 */
export async function codeInterpreterImpl(input) {
	const validated = CodeInterpreterToolSchema.safeParse(input);
	if (!validated.success) {
		return {
			ok: false,
			error: `Invalid input: ${validated.error.issues.map((e) => `${e.path.join(".")}: ${e.message}`).join(", ")}`,
		};
	}

	const { code, timeoutMs, maxResultChars, sessionId } = validated.data;
	const id = sessionId || `codeInterpreter:${Date.now()}:${Math.random().toString(36).slice(2)}`;

	let session;
	try {
		session = ReplSession.getOrCreate(id, { maxResultChars });
		const result = await session.eval(code, timeoutMs);

		if (!result.ok) {
			return {
				ok: false,
				error: result.error?.message || "Code execution failed",
			};
		}

		return { ok: true, data: result.value };
	} catch (err) {
		return { ok: false, error: err?.message || "Code execution failed" };
	} finally {
		if (session) {
			session.dispose();
			ReplSession.deleteSession(id);
		}
	}
}

/**
 * First-class `codeInterpreter` tool. Wraps the sandboxed interpreter so madz
 * can execute JavaScript/TypeScript in an isolated runtime.
 */
export const codeInterpreter = tool(
	async (input) => {
		const result = await codeInterpreterImpl(input);
		return JSON.stringify(result, null, 2);
	},
	{
		name: "codeInterpreter",
		description:
			"Execute JavaScript/TypeScript code in a sandboxed QuickJS WASM runtime. " +
			"The agent can write and run code (compute, transform, verify) in isolation with no host filesystem/network access. " +
			"Enforces a per-call execution timeout and an output/context cap. " +
			"Distinct from the 'code' tool, which is vector-based semantic code search.",
		schema: CodeInterpreterToolSchema,
	},
);
