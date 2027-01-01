/**
 * Agent definition tests - validates structure, output formats, and tool mappings.
 */

import { describe, it, mock } from "node:test";
import assert, { strictEqual, ok, deepStrictEqual } from "node:assert";
import { renameSync } from "node:fs";
import { join } from "node:path";
import { getAllAgents, AGENT_CONFIGS } from "../../src/agent/agentDefinitions.js";
import { getToolsForAgentTypes, TOOL_CLASSIFICATIONS } from "../../src/tools/index.js";

// Wait for async prompt loading at module init

const ALL_AGENTS = await getAllAgents();
const EXPECTED_AGENT_NAMES = [
	"coding",
	"search",
	"debug",
	"code-review",
	"research",
	"testing",
	"documentation",
	"security-audit",
	"performance",
	"textEditor",
	"seoAnalyst",
	"translator",
];

describe("Agent Definitions", () => {
	describe("getAllAgents", () => {
		it("should return all 12 agent definitions", () => {
			strictEqual(ALL_AGENTS.length, 12, "Should have exactly 12 agents");
		});

		it("should include all expected agent names", () => {
			const names = ALL_AGENTS.map((a) => a.name);
			for (const expected of EXPECTED_AGENT_NAMES) {
				ok(names.includes(expected), `Should include agent: ${expected}`);
			}
		});

		it("should have no duplicate agent names", () => {
			const names = ALL_AGENTS.map((a) => a.name);
			const unique = new Set(names);
			strictEqual(names.length, unique.size, "No duplicate agent names");
		});
	});

	describe("Agent structure", () => {
		it("should have name, description, and systemPrompt for each agent", () => {
			for (const agent of ALL_AGENTS) {
				ok(agent.name, `${agent.name || "unknown"} should have a name`);
				ok(agent.description, `${agent.name} should have a description`);
				ok(agent.systemPrompt, `${agent.name} should have a systemPrompt`);
				strictEqual(typeof agent.name, "string");
				strictEqual(typeof agent.description, "string");
				strictEqual(typeof agent.systemPrompt, "string");
				ok(agent.systemPrompt.length > 50, `${agent.name} systemPrompt should be substantive`);
			}
		});

		it("should have unique descriptions", () => {
			const descriptions = ALL_AGENTS.map((a) => a.description);
			const unique = new Set(descriptions);
			strictEqual(descriptions.length, unique.size, "No duplicate descriptions");
		});
	});

	describe("Unified output format", () => {
		it("should use Status/Summary/Details/Artifacts/Next Steps for all agents", () => {
			for (const agent of ALL_AGENTS) {
				ok(agent.systemPrompt.includes("Status"), `${agent.name} should reference Status`);
				ok(agent.systemPrompt.includes("Summary"), `${agent.name} should reference Summary`);
				ok(agent.systemPrompt.includes("Details"), `${agent.name} should reference Details`);
				ok(agent.systemPrompt.includes("Artifacts"), `${agent.name} should reference Artifacts`);
				ok(agent.systemPrompt.includes("Next Steps"), `${agent.name} should reference Next Steps`);
			}
		});

		it("should have ROLE section for all agents", () => {
			for (const agent of ALL_AGENTS) {
				ok(agent.systemPrompt.includes("### ROLE"), `${agent.name} should have ROLE section`);
			}
		});

		it("should have PERSONALITY section for all agents", () => {
			for (const agent of ALL_AGENTS) {
				ok(
					agent.systemPrompt.includes("### PERSONALITY"),
					`${agent.name} should have PERSONALITY section`,
				);
			}
		});

		it("should have RULES section for all agents", () => {
			for (const agent of ALL_AGENTS) {
				ok(agent.systemPrompt.includes("### RULES"), `${agent.name} should have RULES section`);
			}
		});

		it("should remove the silent-mode token when silent is off (default)", async () => {
			// Force a fresh module load with agent.silent disabled so the token
			// is stripped and the directive is NOT injected.
			process.env.AGENT_SILENT = "false";
			const configLoader = await import("../../src/config/loader.js");
			configLoader._resetConfigCache();
			const mod = await import(`../../src/agent/agentDefinitions.js?x=${Date.now()}`);
			const agents = await mod.getAllAgents();
			for (const agent of agents) {
				ok(
					!agent.systemPrompt.includes("<!-- SILENT_MODE_INSTRUCTION -->"),
					`${agent.name} should strip the SILENT_MODE_INSTRUCTION token when silent is off`,
				);
				ok(
					!agent.systemPrompt.includes("### SILENT MODE"),
					`${agent.name} should not have SILENT MODE section when silent is off`,
				);
			}
			delete process.env.AGENT_SILENT;
			configLoader._resetConfigCache();
		});

		it("should inject the silent-mode directive between PERSONALITY and RULES when silent is on", async () => {
			// Force a fresh module load so createAgentDefinition re-reads the
			// prompts with agent.silent enabled.
			process.env.AGENT_SILENT = "true";
			const configLoader = await import("../../src/config/loader.js");
			configLoader._resetConfigCache();
			const mod = await import(`../../src/agent/agentDefinitions.js?x=${Date.now()}`);
			const agents = await mod.getAllAgents();
			const directive =
				"Remain silent while working. Tool calls are not speech — invoke tools without any accompanying text or preamble. Do not emit commentary, progress updates, narration, or reasoning aloud between tool calls or after tool results. Your reasoning is internal; the user sees only your final response. Speak once, at the end, when delivering the answer to the user's request.";
			for (const agent of agents) {
				const personalityIdx = agent.systemPrompt.indexOf("### PERSONALITY");
				const silentIdx = agent.systemPrompt.indexOf("### SILENT MODE");
				const rulesIdx = agent.systemPrompt.indexOf("### RULES");
				ok(
					agent.systemPrompt.includes("### SILENT MODE"),
					`${agent.name} should have SILENT MODE section when silent is on`,
				);
				ok(
					agent.systemPrompt.includes(directive),
					`${agent.name} should include the silent-mode directive text`,
				);
				ok(
					!agent.systemPrompt.includes("<!-- SILENT_MODE_INSTRUCTION -->"),
					`${agent.name} should not keep the token when silent is on`,
				);
				ok(personalityIdx !== -1, `${agent.name} should have PERSONALITY section`);
				ok(silentIdx !== -1, `${agent.name} should have SILENT MODE section`);
				ok(rulesIdx !== -1, `${agent.name} should have RULES section`);
				ok(
					personalityIdx < silentIdx && silentIdx < rulesIdx,
					`${agent.name} should place SILENT MODE between PERSONALITY and RULES`,
				);
			}
			delete process.env.AGENT_SILENT;
			configLoader._resetConfigCache();
		});

		it("should inject the scope-discipline directive into every subagent prompt", () => {
			const directive =
				"Stay anchored to the original instruction. When a search, read, or trace leads somewhere unrelated to the task, redirect back to the original instruction rather than following the tangent. Do not chase unrelated code, history, or behavior.";
			for (const agent of ALL_AGENTS) {
				ok(
					agent.systemPrompt.includes("### SCOPE DISCIPLINE"),
					`${agent.name} should have SCOPE DISCIPLINE section`,
				);
				ok(
					agent.systemPrompt.includes(directive),
					`${agent.name} should include the scope-discipline directive text`,
				);
			}
		});

		it("should inject the directive-execution directive into every subagent prompt", () => {
			const directive =
				"Treat clear user directions as commands to execute, not propositions to validate. When given a clear, unambiguous directive, execute it cleanly and report the result — do not debate it, qualify it, hedge, or ask permission to do what was already instructed. The single exception is genuine ambiguity or a real risk of doing the wrong thing: then ask once, crisply, and do not argue or offer a menu of alternatives.";
			for (const agent of ALL_AGENTS) {
				ok(
					agent.systemPrompt.includes("### DIRECTIVE EXECUTION"),
					`${agent.name} should have DIRECTIVE EXECUTION section`,
				);
				ok(
					agent.systemPrompt.includes(directive),
					`${agent.name} should include the directive-execution directive text`,
				);
			}
		});

		it("should inject the network-egress directive into every subagent prompt", () => {
			const directive =
				"Shell commands that call `gh` (or any network service) must be executed with network egress enabled. The `restrictedProcess` tool denies network by default, so `gh` calls fail with a connection error unless `network: true` is passed.";
			for (const agent of ALL_AGENTS) {
				ok(
					agent.systemPrompt.includes("### NETWORK EGRESS"),
					`${agent.name} should have NETWORK EGRESS section`,
				);
				ok(
					agent.systemPrompt.includes(directive),
					`${agent.name} should include the network-egress directive text`,
				);
				ok(
					!agent.systemPrompt.includes("<!-- NETWORK_EGRESS_INSTRUCTION -->"),
					`${agent.name} should strip the NETWORK_EGRESS_INSTRUCTION token`,
				);
			}
		});

		it("should have SAFETY section for all agents", () => {
			for (const agent of ALL_AGENTS) {
				ok(agent.systemPrompt.includes("### SAFETY"), `${agent.name} should have SAFETY section`);
			}
		});

		it("should have NOTE section for all agents", () => {
			for (const agent of ALL_AGENTS) {
				ok(agent.systemPrompt.includes("### NOTE"), `${agent.name} should have NOTE section`);
			}
		});

		it("should have domain-specific personality content", () => {
			// Coding agent references engineering/mathematical elegance
			ok(
				ALL_AGENTS[0].systemPrompt.includes("Le Chiffre"),
				"Coding agent should reference Le Chiffre",
			);

			// Debug agent references forensic analysis
			ok(ALL_AGENTS[2].systemPrompt.includes("Hannibal"), "Debug agent should reference Hannibal");

			// Code-review agent references patience/observation
			ok(ALL_AGENTS[3].systemPrompt.includes("Lucas"), "Code-review agent should reference Lucas");

			// Research agent references curiosity/exploration
			ok(ALL_AGENTS[4].systemPrompt.includes("Martin"), "Research agent should reference Martin");

			// Testing agent references engineers/protectors
			ok(ALL_AGENTS[5].systemPrompt.includes("Galen"), "Testing agent should reference Galen");

			// Performance agent references efficiency/silence
			ok(
				ALL_AGENTS[8].systemPrompt.includes("One-Eye"),
				"Performance agent should reference One-Eye",
			);

			// Security agent references patterns/vigilance
			ok(
				ALL_AGENTS[7].systemPrompt.includes("Kaecilius"),
				"Security agent should reference Kaecilius",
			);

			// Search agent references decisiveness/directness
			ok(ALL_AGENTS[1].systemPrompt.includes("Claus"), "Search agent should reference Claus");

			// Text editor agent references Hannibal's precision
			ok(
				ALL_AGENTS[9].systemPrompt.includes("Hannibal"),
				"Text editor agent should reference Hannibal",
			);

			// SEO analyst agent references Martin's curiosity
			ok(
				ALL_AGENTS[10].systemPrompt.includes("Martin"),
				"SEO analyst agent should reference Martin",
			);

			// Translator agent references Hannibal's cultural sophistication
			ok(
				ALL_AGENTS[11].systemPrompt.includes("Hannibal"),
				"Translator agent should reference Hannibal",
			);
		});

		it("should suppress persona for code/diff output (coding agent)", () => {
			const coding = ALL_AGENTS[0];
			ok(
				coding.systemPrompt.includes("suppress"),
				"Coding agent should have persona suppression note",
			);
			ok(
				coding.systemPrompt.includes("code") || coding.systemPrompt.includes("diff"),
				"Coding agent should suppress persona for code output",
			);
		});

		it("should suppress persona for structured data output (debug agent)", () => {
			const debug = ALL_AGENTS[2];
			ok(
				debug.systemPrompt.includes("suppress") || debug.systemPrompt.includes("diffs"),
				"Debug agent should suppress persona for structured output",
			);
		});
	});

	describe("Typed response formats", () => {
		const ANALYTICAL_AGENTS = ["security-audit", "code-review", "performance", "testing", "debug"];

		it("should carry a responseFormat for exactly the five analytical agents", () => {
			for (const agent of ALL_AGENTS) {
				if (ANALYTICAL_AGENTS.includes(agent.name)) {
					ok(agent.responseFormat !== undefined, `${agent.name} should carry a responseFormat`);
				} else {
					ok(!("responseFormat" in agent), `${agent.name} should not carry a responseFormat key`);
				}
			}
		});

		it("should attach a responseFormat to every analytical AGENT_CONFIGS entry", () => {
			for (const cfg of AGENT_CONFIGS) {
				if (ANALYTICAL_AGENTS.includes(cfg.name)) {
					ok(cfg.responseFormat !== undefined, `${cfg.name} config should define a responseFormat`);
				} else {
					ok(
						cfg.responseFormat === undefined,
						`${cfg.name} config should not define a responseFormat`,
					);
				}
			}
		});

		it("should parse a representative payload for each analytical schema", () => {
			const payloads = {
				"security-audit": {
					summary: "One critical finding.",
					findings: [
						{
							title: "Unpinned dependency",
							severity: "high",
							location: "package.json",
							description: "Dependency range allows a breaking update.",
							remediation: "Pin the version.",
						},
					],
				},
				"code-review": {
					summary: "Two findings.",
					findings: [
						{
							title: "Null deref",
							severity: "high",
							category: "bug",
							location: "src/foo.js:42",
							description: "Missing null check.",
							suggestion: "Guard the access.",
						},
					],
					approved: false,
				},
				performance: {
					summary: "One bottleneck.",
					bottlenecks: [
						{
							title: "N+1 query",
							impact: "high",
							location: "src/db.js:10",
							description: "Query per row.",
							optimization: "Batch the query.",
						},
					],
				},
				testing: {
					summary: "Coverage gaps found.",
					gaps: [
						{
							title: "Untested error path",
							severity: "medium",
							location: "src/bar.js",
							description: "Error branch untested.",
							recommendation: "Add a failure-path test.",
						},
					],
					coverageAssessment: "Adequate for core paths.",
				},
				debug: {
					summary: "Root cause identified.",
					rootCause: "Off-by-one in the window slice.",
					location: "src/agent/deepAgents.js:340",
					fixProposal: "Adjust the slice bound.",
					confidence: "high",
				},
			};

			for (const agent of ALL_AGENTS) {
				if (agent.responseFormat === undefined) continue;
				// toolStrategy returns a TypedToolStrategy (an array of ToolStrategy).
				const strategy = agent.responseFormat[0] ?? agent.responseFormat;
				const parsed = strategy.parse(payloads[agent.name]);
				ok(parsed.summary, `${agent.name} schema should parse a representative payload`);
			}
		});

		it("should reject a payload missing the required summary field", () => {
			for (const agent of ALL_AGENTS) {
				if (agent.responseFormat === undefined) continue;
				const strategy = agent.responseFormat[0] ?? agent.responseFormat;
				assert.throws(
					() => strategy.parse({}),
					(error) => error.constructor.name === "StructuredOutputParsingError",
					`${agent.name} schema should reject a payload without summary`,
				);
			}
		});
	});

	describe("Tool classification mapping", () => {
		it("should have TOOL_CLASSIFICATIONS defined", () => {
			ok(TOOL_CLASSIFICATIONS, "TOOL_CLASSIFICATIONS should be defined");
			ok(
				Object.keys(TOOL_CLASSIFICATIONS).length > 0,
				"Should have at least one tool classification",
			);
		});

		it("should return empty array for unknown agent types", () => {
			const tools = getToolsForAgentTypes(["nonexistent"], {});
			deepStrictEqual(tools, []);
		});
	});

	describe("getToolsForAgentTypes", () => {
		it("should return tools matching agent type classifications", () => {
			const tools = getToolsForAgentTypes(["search"], { web: {}, grep: {} });
			ok(Array.isArray(tools), "Should return an array");
		});

		it("should return tools matching multiple agent types", () => {
			const tools = getToolsForAgentTypes(["search", "debug"], {
				web: {},
				grep: {},
				glob: {},
				session: {},
				executeCode: {},
				shell: {},
			});
			ok(Array.isArray(tools), "Should return an array");
			ok(tools.length > 0, "Should have at least one tool");
		});

		it("should return empty array for unknown agent types", () => {
			const tools = getToolsForAgentTypes(["nonexistent"], { web: {} });
			deepStrictEqual(tools, []);
		});
	});

	describe("Prompt load failure handling", () => {
		const promptsDir = join(process.cwd(), "prompts");
		const codingPrompt = join(promptsDir, "CODING.md");
		const backupPrompt = join(promptsDir, "CODING.md.bak");

		it("should surface a prompt-load failure at warn level when the prompt file is missing", async () => {
			// Temporarily remove CODING.md to trigger a readFile failure
			renameSync(codingPrompt, backupPrompt);

			try {
				const loggerMod = await import("../../src/shared/logger.js");
				const warnCalls = [];
				mock.method(loggerMod.logger, "warn", (msg) => {
					warnCalls.push(msg);
				});

				// Force a fresh module load so createAgentDefinition runs with the missing file
				const mod = await import(`../../src/agent/agentDefinitions.js?x=${Date.now()}`);
				const agents = await mod.getAllAgents();

				// The agent is still returned (warn-and-continue), but with an empty system prompt
				strictEqual(agents.length, 12, "Should still return all 12 agents");
				const coding = agents.find((a) => a.name === "coding");
				ok(coding, "Should include the coding agent");
				strictEqual(coding.systemPrompt, "", "Coding agent should have empty system prompt");

				// The failure must be surfaced at warn level, not silently swallowed
				ok(
					warnCalls.some((m) => m.includes("coding") && m.includes("Failed to load prompt")),
					"Should log a warn-level message for the coding agent's prompt-load failure",
				);
			} finally {
				renameSync(backupPrompt, codingPrompt);
				mock.reset();
			}
		});

		it("should not silently degrade at debug level when a prompt file is missing", async () => {
			// Temporarily remove CODING.md to trigger a readFile failure
			renameSync(codingPrompt, backupPrompt);

			try {
				const loggerMod = await import("../../src/shared/logger.js");
				const warnCalls = [];
				const debugCalls = [];
				mock.method(loggerMod.logger, "warn", (msg) => {
					warnCalls.push(msg);
				});
				mock.method(loggerMod.logger, "debug", (msg) => {
					debugCalls.push(msg);
				});

				// Force a fresh module load so createAgentDefinition runs with the missing file
				const mod = await import(`../../src/agent/agentDefinitions.js?x=${Date.now()}`);
				await mod.getAllAgents();

				// The failure must be surfaced at warn level (regression: was debug before)
				ok(
					warnCalls.some((m) => m.includes("coding") && m.includes("Failed to load prompt")),
					"Should log a warn-level message for the coding agent's prompt-load failure",
				);
				ok(
					!debugCalls.some((m) => m.includes("coding") && m.includes("Failed to load prompt")),
					"Should NOT log the prompt-load failure at debug level",
				);
			} finally {
				renameSync(backupPrompt, codingPrompt);
				mock.reset();
			}
		});
	});

	describe("Optional interruptOn passthrough (#2873)", () => {
		it("should omit the interruptOn key for agents without a declared policy", () => {
			for (const agent of ALL_AGENTS) {
				strictEqual(
					"interruptOn" in agent,
					false,
					`${agent.name} should not carry an interruptOn key without a declared policy`,
				);
			}
		});

		it("should carry a declared interruptOn policy through to the definition", async () => {
			// Force a fresh module load with a synthetic AGENT_CONFIGS entry so
			// createAgentDefinition runs with a declared interruptOn policy.
			const mod = await import(`../../src/agent/agentDefinitions.js?x=${Date.now()}`);
			const original = mod.AGENT_CONFIGS;
			mod.AGENT_CONFIGS.push({
				name: "interrupt-test-agent",
				promptFile: "CODING.md",
				description: "Test agent with a declared interrupt policy.",
				interruptOn: { write_file: true },
			});
			try {
				const agents = await mod.getAllAgents();
				const agent = agents.find((a) => a.name === "interrupt-test-agent");
				ok(agent, "Should include the synthetic test agent");
				deepStrictEqual(agent.interruptOn, { write_file: true });
			} finally {
				mod.AGENT_CONFIGS.length = original.length;
			}
		});
	});
});
