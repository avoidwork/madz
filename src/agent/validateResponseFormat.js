import { buildResponseFormatZodSchema } from "../config/schemas/responseFormat.js";
import { ResponseFormatValidationError } from "./responseFormatValidation.js";

/**
 * Maximum length of the received value in error messages.
 * @type {number}
 */
const MAX_RECEIVED_LENGTH = 200;

/**
 * Validate a subagent's final output against its responseFormat schema.
 *
 * If the output conforms, returns the parsed/validated result.
 * If validation fails, throws a ResponseFormatValidationError with the
 * structured error details. Never falls back to raw text (fail closed).
 *
 * @param {string|Object} output - The raw subagent output (string or parsed object)
 * @param {Object} responseFormatConfig - The responseFormat configuration
 * @param {string} subagentName - Name of the subagent for error reporting
 * @returns {Object} The validated result
 * @throws {ResponseFormatValidationError} When validation fails
 */
export function validateResponseFormat(output, responseFormatConfig, subagentName) {
	// Parse the output if it's a string
	let parsed = output;
	if (typeof output === "string") {
		try {
			parsed = JSON.parse(output);
		} catch {
			// Not valid JSON — this is a validation failure
			throw new ResponseFormatValidationError({
				subagent: subagentName,
				field: "",
				expected: "valid JSON object matching the responseFormat schema",
				received: truncate(String(output)),
				code: "invalid_json",
			});
		}
	}

	// Build the Zod schema from the config
	const zodSchema = buildResponseFormatZodSchema(responseFormatConfig);

	// Validate
	const result = zodSchema.safeParse(parsed);

	if (result.success) {
		return result.data;
	}

	// Extract the first error for the structured error response
	const firstError = result.error.issues[0];
	const fieldPath = firstError.path.join(".") || "";
	const expected = firstError.message;
	const received = truncate(JSON.stringify(firstError.input ?? parsed));
	const code = firstError.code;

	throw new ResponseFormatValidationError({
		subagent: subagentName,
		field: fieldPath,
		expected,
		received,
		code,
	});
}

/**
 * Truncate a string to the maximum received length.
 * @param {string} str - String to truncate
 * @returns {string} Truncated string
 */
function truncate(str) {
	if (str.length <= MAX_RECEIVED_LENGTH) return str;
	return str.slice(0, MAX_RECEIVED_LENGTH) + "...";
}
