/**
 * Structured error thrown when a subagent's final output fails
 * responseFormat validation. Contains the field path that failed,
 * the expected type, the received value, and the Zod error code.
 */
export class ResponseFormatValidationError extends Error {
	/**
	 * @param {Object} options - Error options
	 * @param {string} options.subagent - Name of the subagent that failed validation
	 * @param {string} options.field - Dot-path to the failing field
	 * @param {string} options.expected - Description of the expected type
	 * @param {string} options.received - Truncated received value
	 * @param {string} options.code - Zod error code
	 */
	constructor({ subagent, field, expected, received, code }) {
		const message =
			`Subagent "${subagent}" responseFormat validation failed: ` +
			`field "${field}" expected ${expected}, received ${received}`;
		super(message);
		this.name = "ResponseFormatValidationError";
		this.subagent = subagent;
		this.field = field;
		this.expected = expected;
		this.received = received;
		this.code = code;
	}
}
