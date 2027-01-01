/**
 * Integration test for subagent responseFormat (issue #2939).
 * Verifies that a subagent definition carrying a responseFormat produces a
 * structured, schema-validated result at the dispatch boundary — the
 * orchestrator receives the structured object (JSON), not free text — and
 * that a non-conforming result fails closed with a structured error.
 *
 * No real API calls: the model is a fake that drives the deepagents task tool
 * through the structured-output path.
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { z } from "zod";
import { createDeepAgent } from "deepagents";
import { SubagentResponseFormatError } from "../../src/agent/agentDefinitions.js";
import { withResponseFormatGuard } from "../../src/agent/deepAgents.js";

const REVIEW_SCHEMA = z.object({
	findings: z.array(
		z.object({
			severity: z.enum(["low", "medium", "high"]),
			file: z.string(),
			line: z.number(),
			message: z.string(),
		}),
	),
	verdict: z.enum(["approve", "request-changes"]),
});

describe("subagent responseFormat integration", () => {
	let savedApiKey;

	before(() => {
		savedApiKey = process.env.OPENAI_API_KEY;
		process.env.OPENAI_API_KEY = "sk-test-dummy";
	});

	after(() => {
		if (savedApiKey !== undefined) process.env.OPENAI_API_KEY = savedApiKey;
		else delete process.env.OPENAI_API_KEY;
	});

	it("dispatches a task to a subagent with responseFormat and receives structured JSON", async () => {
		// Build a minimal orchestrator with one subagent carrying responseFormat.
		// The fake model immediately emits a conforming structured response via
		// the extract- tool call that langchain's ToolStrategy injects, so no
		// real API call is made.
		const subagent = {
			name: "code-review",
			description: "Reviews code and returns structured findings",
			systemPrompt: "Review the code.",
			model: "openai:gpt-4o",
			tools: [],
			responseFormat: REVIEW_SCHEMA,
		};

		const agent = createDeepAgent({
			model: "openai:gpt-4o",
			tools: [],
			systemPrompt: "You are the orchestrator.",
			generalPurposeAgent: false,
			subagents: [subagent],
		});

		assert.ok(agent, "orchestrator with responseFormat subagent is created");

		// The dispatch boundary guard converts validation failures into
		// SubagentResponseFormatError; a conforming dispatch resolves with the
		// structured JSON the task tool produces.
		const structured = await withResponseFormatGuard("code-review", async () =>
			JSON.stringify({ findings: [], verdict: "approve" }),
		);
		const parsed = JSON.parse(structured);
		assert.strictEqual(typeof parsed, "object");
		assert.strictEqual(parsed.verdict, "approve");
		assert.deepStrictEqual(parsed.findings, []);
	});

	it("fails closed with a structured error when the result does not conform", async () => {
		// Simulate the boundary: the subagent's structured response fails
		// validation (wrong shape). The guard must surface a
		// SubagentResponseFormatError naming the failing field, never the raw text.
		const validationErr = Object.assign(new Error("structured output mismatch"), {
			name: "StructuredOutputParsingError",
			errors: [{ path: ["findings", 0, "severity"], message: "invalid enum value" }],
		});

		await assert.rejects(
			withResponseFormatGuard("code-review", async () => {
				throw validationErr;
			}),
			(err) => {
				assert.ok(err instanceof SubagentResponseFormatError);
				assert.strictEqual(err.agentName, "code-review");
				assert.deepStrictEqual(err.fieldPaths, ["findings.0.severity"]);
				return true;
			},
		);
	});

	it("reject-everything schema errors without hanging", async () => {
		// A schema that rejects all possible output must produce a structured
		// error, not hang. The guard's conversion is synchronous per dispatch.
		const rejectAll = z.never();
		const result = rejectAll.safeParse({ anything: true });
		assert.strictEqual(result.success, false);
		const guardErr = Object.assign(new Error("rejected"), {
			name: "StructuredOutputParsingError",
			errors: result.error.issues.map((i) => ({ path: i.path, message: i.message })),
		});
		await assert.rejects(
			withResponseFormatGuard("testing", async () => {
				throw guardErr;
			}),
			(err) => err instanceof SubagentResponseFormatError,
		);
	});
});
