import { describe, it } from "node:test";
import { deepStrictEqual, ok } from "node:assert";

import {
	ORCHESTRATOR_TOOLS,
	TOOL_CLASSIFICATIONS,
	getToolsForAgentTypes,
} from "../../src/tools/index.js";

// Import TOOLS dynamically since it depends on runtime config
let TOOLS;
async function loadTools() {
	if (!TOOLS) {
		const mod = await import("../../src/tools/index.js");
		TOOLS = mod.TOOLS;
	}
	return TOOLS;
}

describe("orchestrator - cronJob access", () => {
	it("ORCHESTRATOR_TOOLS should include cronJob", () => {
		ok(ORCHESTRATOR_TOOLS.includes("cronJob"), "ORCHESTRATOR_TOOLS should include cronJob");
	});

	it("ORCHESTRATOR_TOOLS should be an array of strings", () => {
		deepStrictEqual(
			typeof ORCHESTRATOR_TOOLS,
			"object",
			"ORCHESTRATOR_TOOLS should be an object (array)",
		);
		deepStrictEqual(
			Array.isArray(ORCHESTRATOR_TOOLS),
			true,
			"ORCHESTRATOR_TOOLS should be an array",
		);
		ORCHESTRATOR_TOOLS.forEach((tool) => {
			deepStrictEqual(typeof tool, "string", `Each tool should be a string, got ${typeof tool}`);
		});
	});

	it("cronJob should be classified for orchestrator", () => {
		ok(TOOL_CLASSIFICATIONS.cronJob, "cronJob should have a TOOL_CLASSIFICATIONS entry");
		ok(
			TOOL_CLASSIFICATIONS.cronJob.includes("orchestrator"),
			"cronJob should include orchestrator in its classifications",
		);
	});

	it("cronJob should retain its existing classifications", () => {
		ok(
			TOOL_CLASSIFICATIONS.cronJob.includes("security-audit"),
			"cronJob should still include security-audit",
		);
		ok(
			TOOL_CLASSIFICATIONS.cronJob.includes("performance"),
			"cronJob should still include performance",
		);
	});

	it("getToolsForAgentTypes should return cronJob for orchestrator type", async () => {
		const tools = await loadTools();
		const toolsForOrchestrator = getToolsForAgentTypes(["orchestrator"], tools);
		ok(
			toolsForOrchestrator.includes("cronJob"),
			"getToolsForAgentTypes(['orchestrator']) should include cronJob",
		);
	});

	it("getToolsForAgentTypes should return cronJob for security-audit type", async () => {
		const tools = await loadTools();
		const toolsForSecurity = getToolsForAgentTypes(["security-audit"], tools);
		ok(
			toolsForSecurity.includes("cronJob"),
			"getToolsForAgentTypes(['security-audit']) should include cronJob",
		);
	});

	it("getToolsForAgentTypes should return cronJob for performance type", async () => {
		const tools = await loadTools();
		const toolsForPerformance = getToolsForAgentTypes(["performance"], tools);
		ok(
			toolsForPerformance.includes("cronJob"),
			"getToolsForAgentTypes(['performance']) should include cronJob",
		);
	});
});

describe("orchestrator - image access", () => {
	it("ORCHESTRATOR_TOOLS should include image", () => {
		ok(ORCHESTRATOR_TOOLS.includes("image"), "ORCHESTRATOR_TOOLS should include image");
	});

	it("image should be classified for subagent types", () => {
		ok(TOOL_CLASSIFICATIONS.image, "image should have a TOOL_CLASSIFICATIONS entry");
		ok(
			TOOL_CLASSIFICATIONS.image.includes("coding"),
			"image should include coding in its classifications",
		);
		ok(
			TOOL_CLASSIFICATIONS.image.includes("documentation"),
			"image should include documentation in its classifications",
		);
	});

	it("getToolsForAgentTypes should return image for coding type", async () => {
		const tools = await loadTools();
		const toolsForCoding = getToolsForAgentTypes(["coding"], tools);
		ok(toolsForCoding.includes("image"), "getToolsForAgentTypes(['coding']) should include image");
	});
});

describe("orchestrator - git access", () => {
	it("ORCHESTRATOR_TOOLS should include git", () => {
		ok(ORCHESTRATOR_TOOLS.includes("git"), "ORCHESTRATOR_TOOLS should include git");
	});

	it("git should be classified for subagent types", () => {
		ok(TOOL_CLASSIFICATIONS.git, "git should have a TOOL_CLASSIFICATIONS entry");
		ok(
			TOOL_CLASSIFICATIONS.git.includes("coding"),
			"git should include coding in its classifications",
		);
	});

	it("getToolsForAgentTypes should return git for coding type", async () => {
		const tools = await loadTools();
		const toolsForCoding = getToolsForAgentTypes(["coding"], tools);
		ok(toolsForCoding.includes("git"), "getToolsForAgentTypes(['coding']) should include git");
	});
});

describe("orchestrator - archive access", () => {
	it("ORCHESTRATOR_TOOLS should include archive", () => {
		ok(ORCHESTRATOR_TOOLS.includes("archive"), "ORCHESTRATOR_TOOLS should include archive");
	});

	it("archive should be classified for subagent types", () => {
		ok(TOOL_CLASSIFICATIONS.archive, "archive should have a TOOL_CLASSIFICATIONS entry");
		ok(
			TOOL_CLASSIFICATIONS.archive.includes("coding"),
			"archive should include coding in its classifications",
		);
	});

	it("getToolsForAgentTypes should return archive for coding type", async () => {
		const tools = await loadTools();
		const toolsForCoding = getToolsForAgentTypes(["coding"], tools);
		ok(
			toolsForCoding.includes("archive"),
			"getToolsForAgentTypes(['coding']) should include archive",
		);
	});
});

describe("orchestrator - diagram access", () => {
	it("ORCHESTRATOR_TOOLS should include diagram", () => {
		ok(ORCHESTRATOR_TOOLS.includes("diagram"), "ORCHESTRATOR_TOOLS should include diagram");
	});

	it("diagram should be classified for subagent types", () => {
		ok(TOOL_CLASSIFICATIONS.diagram, "diagram should have a TOOL_CLASSIFICATIONS entry");
		ok(
			TOOL_CLASSIFICATIONS.diagram.includes("coding"),
			"diagram should include coding in its classifications",
		);
	});

	it("getToolsForAgentTypes should return diagram for coding type", async () => {
		const tools = await loadTools();
		const toolsForCoding = getToolsForAgentTypes(["coding"], tools);
		ok(
			toolsForCoding.includes("diagram"),
			"getToolsForAgentTypes(['coding']) should include diagram",
		);
	});
});

describe("orchestrator - sql access", () => {
	it("ORCHESTRATOR_TOOLS should include sql", () => {
		ok(ORCHESTRATOR_TOOLS.includes("sql"), "ORCHESTRATOR_TOOLS should include sql");
	});

	it("sql should be classified for subagent types", () => {
		ok(TOOL_CLASSIFICATIONS.sql, "sql should have a TOOL_CLASSIFICATIONS entry");
		ok(
			TOOL_CLASSIFICATIONS.sql.includes("coding"),
			"sql should include coding in its classifications",
		);
	});

	it("getToolsForAgentTypes should return sql for coding type", async () => {
		const tools = await loadTools();
		const toolsForCoding = getToolsForAgentTypes(["coding"], tools);
		ok(toolsForCoding.includes("sql"), "getToolsForAgentTypes(['coding']) should include sql");
	});
});

describe("orchestrator - jira access", () => {
	it("ORCHESTRATOR_TOOLS should include jira", () => {
		ok(ORCHESTRATOR_TOOLS.includes("jira"), "ORCHESTRATOR_TOOLS should include jira");
	});

	it("jira should be classified for subagent types", () => {
		ok(TOOL_CLASSIFICATIONS.jira, "jira should have a TOOL_CLASSIFICATIONS entry");
		ok(
			TOOL_CLASSIFICATIONS.jira.includes("coding"),
			"jira should include coding in its classifications",
		);
	});

	it("getToolsForAgentTypes should return jira for coding type", async () => {
		const tools = await loadTools();
		const toolsForCoding = getToolsForAgentTypes(["coding"], tools);
		ok(toolsForCoding.includes("jira"), "getToolsForAgentTypes(['coding']) should include jira");
	});
});

describe("orchestrator - confluence access", () => {
	it("ORCHESTRATOR_TOOLS should include confluence", () => {
		ok(ORCHESTRATOR_TOOLS.includes("confluence"), "ORCHESTRATOR_TOOLS should include confluence");
	});

	it("confluence should be classified for subagent types", () => {
		ok(TOOL_CLASSIFICATIONS.confluence, "confluence should have a TOOL_CLASSIFICATIONS entry");
		ok(
			TOOL_CLASSIFICATIONS.confluence.includes("coding"),
			"confluence should include coding in its classifications",
		);
	});

	it("getToolsForAgentTypes should return confluence for coding type", async () => {
		const tools = await loadTools();
		const toolsForCoding = getToolsForAgentTypes(["coding"], tools);
		ok(
			toolsForCoding.includes("confluence"),
			"getToolsForAgentTypes(['coding']) should include confluence",
		);
	});
});

describe("orchestrator - textEditor base toolset", () => {
	it("textEditor should be classified for the base toolset", () => {
		for (const tool of ["file", "clarify", "date", "memory", "todo", "discovery"]) {
			ok(
				TOOL_CLASSIFICATIONS[tool]?.includes("textEditor"),
				`${tool} should include textEditor in its classifications`,
			);
		}
	});

	it("getToolsForAgentTypes should return the base toolset for textEditor type", async () => {
		const tools = await loadTools();
		const toolsForTextEditor = getToolsForAgentTypes(["textEditor"], tools);
		for (const tool of ["file", "clarify", "date", "memory", "todo", "discovery"]) {
			ok(
				toolsForTextEditor.includes(tool),
				`getToolsForAgentTypes(['textEditor']) should include ${tool}`,
			);
		}
	});
});

describe("orchestrator - seoAnalyst base toolset and web", () => {
	it("seoAnalyst should be classified for the base toolset and web", () => {
		for (const tool of ["file", "clarify", "date", "memory", "todo", "discovery", "web"]) {
			ok(
				TOOL_CLASSIFICATIONS[tool]?.includes("seoAnalyst"),
				`${tool} should include seoAnalyst in its classifications`,
			);
		}
	});

	it("getToolsForAgentTypes should return the base toolset and web for seoAnalyst type", async () => {
		const tools = await loadTools();
		const toolsForSeo = getToolsForAgentTypes(["seoAnalyst"], tools);
		for (const tool of ["file", "clarify", "date", "memory", "todo", "discovery", "web"]) {
			ok(
				toolsForSeo.includes(tool),
				`getToolsForAgentTypes(['seoAnalyst']) should include ${tool}`,
			);
		}
	});
});

describe("orchestrator - translator base toolset", () => {
	it("translator should be classified for the base toolset", () => {
		for (const tool of ["file", "clarify", "date", "memory", "todo", "discovery"]) {
			ok(
				TOOL_CLASSIFICATIONS[tool]?.includes("translator"),
				`${tool} should include translator in its classifications`,
			);
		}
	});

	it("getToolsForAgentTypes should return the base toolset for translator type", async () => {
		const tools = await loadTools();
		const toolsForTranslator = getToolsForAgentTypes(["translator"], tools);
		for (const tool of ["file", "clarify", "date", "memory", "todo", "discovery"]) {
			ok(
				toolsForTranslator.includes(tool),
				`getToolsForAgentTypes(['translator']) should include ${tool}`,
			);
		}
	});
});

describe("orchestrator - testing process and git access", () => {
	it("testing should be classified for process and git", () => {
		ok(
			TOOL_CLASSIFICATIONS.process?.includes("testing"),
			"process should include testing in its classifications",
		);
		ok(
			TOOL_CLASSIFICATIONS.git?.includes("testing"),
			"git should include testing in its classifications",
		);
	});

	it("getToolsForAgentTypes should return process and git for testing type", async () => {
		const tools = await loadTools();
		const toolsForTesting = getToolsForAgentTypes(["testing"], tools);
		ok(
			toolsForTesting.includes("process"),
			"getToolsForAgentTypes(['testing']) should include process",
		);
		ok(toolsForTesting.includes("git"), "getToolsForAgentTypes(['testing']) should include git");
	});
});

describe("orchestrator - security-audit process and git access", () => {
	it("security-audit should be classified for process and git", () => {
		ok(
			TOOL_CLASSIFICATIONS.process?.includes("security-audit"),
			"process should include security-audit in its classifications",
		);
		ok(
			TOOL_CLASSIFICATIONS.git?.includes("security-audit"),
			"git should include security-audit in its classifications",
		);
	});

	it("getToolsForAgentTypes should return process and git for security-audit type", async () => {
		const tools = await loadTools();
		const toolsForSecurity = getToolsForAgentTypes(["security-audit"], tools);
		ok(
			toolsForSecurity.includes("process"),
			"getToolsForAgentTypes(['security-audit']) should include process",
		);
		ok(
			toolsForSecurity.includes("git"),
			"getToolsForAgentTypes(['security-audit']) should include git",
		);
	});
});

describe("orchestrator - performance calendar exclusion", () => {
	it("performance should not be classified for calendar", () => {
		ok(
			!TOOL_CLASSIFICATIONS.calendar?.includes("performance"),
			"calendar should not include performance in its classifications",
		);
	});

	it("getToolsForAgentTypes should not return calendar for performance type", async () => {
		const tools = await loadTools();
		const toolsForPerformance = getToolsForAgentTypes(["performance"], tools);
		ok(
			!toolsForPerformance.includes("calendar"),
			"getToolsForAgentTypes(['performance']) should not include calendar",
		);
	});
});
