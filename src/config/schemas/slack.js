import { z } from "zod";

/**
 * Policy for the `slack` tool. Lives in server-side config so the model cannot
 * change the mode or enable the tool without operator action.
 */
export const SlackSchema = z.object({
	/** Register the `slack` tool. Defaults to false — opt-in. Env: `SLACK_ENABLED`. */
	enabled: z.boolean().default(false),
	/** Operating mode: "notify" (send-only) or "conversation" (adds receive via inbox). Env: `SLACK_MODE`. */
	mode: z.enum(["notify", "conversation"]).default("notify"),
});
