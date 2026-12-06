/**
 * Audio domain tool — dispatches on an `action` enum.
 * `transcribe` converts an audio file to text; `speak` converts text to speech.
 * @module tools/audio
 */

import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { transcribeImpl } from "./transcribe.js";
import { speakImpl } from "./speak.js";

export { transcribeImpl } from "./transcribe.js";
export { speakImpl } from "./speak.js";

// ---------------------------------------------------------------------------
// Action dispatch
// ---------------------------------------------------------------------------

/**
 * Valid actions for the audio domain tool.
 * @type {string[]}
 */
export const AUDIO_ACTIONS = ["transcribe", "speak"];

/**
 * Dispatch the `audio` domain tool on its `action` field.
 * @param {object} input - Tool input with action and action-specific fields
 * @param {string} input.action - Action to perform: transcribe or speak
 * @param {object} [options] - Runtime options
 * @param {string} [options.openaiApiKey] - Resolved OpenAI API key
 * @returns {Promise<{ ok: boolean, error?: string }>} Structured result
 */
export async function audioImpl(input, options = {}) {
	const { action, ...actionInput } = input;

	if (!action || !AUDIO_ACTIONS.includes(action)) {
		return {
			ok: false,
			error: `Invalid action: ${action}. Must be one of: ${AUDIO_ACTIONS.join(", ")}`,
		};
	}

	switch (action) {
		case "transcribe":
			return transcribeImpl(actionInput, options);
		case "speak":
			return speakImpl(actionInput, options);
		default:
			return { ok: false, error: `Invalid action: ${action}` };
	}
}

// ---------------------------------------------------------------------------
// Zod schema
// ---------------------------------------------------------------------------

/**
 * Schema for the audio domain tool.
 *
 * A single flat object with an `action` enum so the serialized JSON schema is
 * a plain object rather than a top-level `oneOf`. Per-action field validity is
 * enforced in `superRefine` against the action's own requirements.
 */
export const audioSchema = z
	.object({
		action: z.enum(AUDIO_ACTIONS).describe("The audio operation to perform"),
		path: z.string().optional().describe("Path to the audio file (transcribe action)"),
		language: z.string().optional().describe("Language hint (transcribe action)"),
		prompt: z.string().optional().describe("Context prompt (transcribe action)"),
		text: z.string().optional().describe("Text to convert to speech (speak action)"),
		voice: z.string().optional().describe("Voice for speech synthesis (speak action)"),
		model: z.string().optional().describe("Model (speak action)"),
		speed: z.number().optional().describe("Speaking speed (speak action)"),
		timeout: z.number().optional().describe("Request timeout in ms (speak action)"),
		outputPath: z.string().optional().describe("Output .mp3 path (speak action)"),
		openaiApiKey: z.string().optional().describe("OpenAI API key (both actions)"),
	})
	.superRefine((data, ctx) => {
		const { action } = data;
		// Reject fields that only apply to a different action.
		const rejectField = (field, allowedActions) => {
			if (data[field] !== undefined && !allowedActions.includes(action)) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: [field],
					message: `'${field}' is only valid for the '${allowedActions.join("' or '")}' action`,
				});
			}
		};
		rejectField("language", ["transcribe"]);
		rejectField("prompt", ["transcribe"]);
		rejectField("text", ["speak"]);
		rejectField("voice", ["speak"]);
		rejectField("speed", ["speak"]);
		rejectField("outputPath", ["speak"]);

		if (action === "transcribe" && !data.path) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["path"],
				message: "path is required for the 'transcribe' action",
			});
		}

		if (action === "speak" && !data.text) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["text"],
				message: "text is required for the 'speak' action",
			});
		}
	});

// ---------------------------------------------------------------------------
// LangChain Tool instance
// ---------------------------------------------------------------------------

/**
 * LangChain Tool instance for the audio domain.
 */
export const audio = tool(audioImpl, {
	name: "audio",
	description:
		"Audio domain tool. Dispatches on an `action` enum: `transcribe` (convert an audio file to text, using the OpenAI audio/transcriptions endpoint when an API key is set and falling back to a local Whisper model) and `speak` (convert text to speech via OpenAI TTS, saving MP3 to config.memory.toolsDir and returning a MEDIA: path).",
	schema: audioSchema,
});
