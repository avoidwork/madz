import { z } from "zod";
import { FallbackModelsSchema } from "./fallbackModels.js";

/**
 * The `subAgentsFallbackModels` config section: per-subagent fallback chain
 * overrides keyed by subagent name. Each value is an ordered list of
 * `provider:model` strings validated by the same schema as the global
 * `fallbackModels` section.
 *
 * An explicit empty list disables fallback for that subagent; an absent key
 * means the subagent inherits the global chain. Defaults to `{}` so the
 * feature is off unless explicitly configured.
 * @type {z.ZodRecord}
 */
export const SubAgentsFallbackModelsSchema = z.record(z.string(), FallbackModelsSchema).default({});
