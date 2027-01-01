import { z } from "zod";

/**
 * Per-subagent interruptOn overrides, keyed by agent name.
 * Each value is an array of tool names that trigger HITL interrupts
 * for that subagent. An empty array means the subagent never interrupts.
 * @type {z.ZodRecord}
 */
export const SubAgentsInterruptOnSchema = z.record(z.string(), z.array(z.string())).default({});
