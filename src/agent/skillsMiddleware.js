import { z } from "zod";
import micromatch from "micromatch";
import { resolve } from "node:path";
import { createMiddleware } from "langchain";
import { StateSchema, Command, Overwrite, ReducedValue } from "@langchain/langgraph";
import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { skillsMetadataValue, filesValue, pinnedSkillsValue } from "deepagents";
import { TOOL_PERMISSIONS } from "../tools/index.js";
import { logger } from "../shared/logger.js";

/**
 * Skills System prompt template injected by the replacement middleware.
 *
 * This replaces deepagents' hardcoded `SKILLS_SYSTEM_PROMPT`, which instructs
 * the agent to `read_file` the SKILL.md path. madz ships a `skill` tool that
 * loads the body (and a supporting-file inventory) deterministically, so the
 * prompt directs the agent to that tool instead.
 */
const SKILLS_SYSTEM_PROMPT = `
  ## Skills System

  You have access to a skills library that provides specialized capabilities and domain knowledge.

  {skills_locations}

  **Available Skills:**

  {skills_list}

  **How to Use Skills (Progressive Disclosure):**

  Skills follow a **progressive disclosure** pattern - you know they exist (name + description above), but you only load the full instructions when needed:

  1. **Recognize when a skill applies**: Check if the user's task matches any skill's description.
  2. **Load the skill's instructions**: Use the \`skill\` tool with the skill's name. It returns the full SKILL.md body plus a list of the skill's supporting files (scripts/, references/, assets/).
  3. **Follow the skill's instructions**: SKILL.md contains step-by-step workflows, best practices, and examples.
  4. **Access supporting files**: Use the file paths returned by the \`skill\` tool, or read them from the skill's directory.

  **When to Use Skills:**
  - When the user's request matches a skill's domain (e.g., "research X" → web-research skill)
  - When you need specialized knowledge or structured workflows
  - When a skill provides proven patterns for complex tasks

  **Skills are Self-Documenting:**
  - Each SKILL.md tells you exactly what the skill does and how to use it
  - Use the \`skill\` tool to load a skill's instructions on demand

  **Example Workflow:**

  User: "Can you research the latest developments in quantum computing?"

  1. Check available skills above → See "web-research" skill
  2. Load the skill: \`skill({ name: "web-research" })\`
  3. Follow the skill's research workflow (search → organize → synthesize)
  4. Use any helper scripts or references listed in the skill's file inventory

  Remember: Skills are tools to make you more capable and consistent. When in doubt, check if a skill exists for the task!
`;

/**
 * Format the skill sources for display in the system prompt.
 * @param {string[]} sources - Skill source paths
 * @returns {string} Formatted sources section
 */
function formatSkillsLocations(sources) {
	if (sources.length === 0) return "**Skills Sources:** None configured";
	const lines = [];
	for (let i = 0; i < sources.length; i++) {
		const sourcePath = sources[i];
		const name =
			sourcePath
				.replace(/[/\\]$/, "")
				.split(/[/\\]/)
				.filter(Boolean)
				.pop()
				?.replace(/^./, (c) => c.toUpperCase()) || "Skills";
		const suffix = i === sources.length - 1 ? " (higher priority)" : "";
		lines.push(`**${name} Skills**: \`${sourcePath}\`${suffix}`);
	}
	return lines.join("\n");
}

/**
 * Format the skill catalog for display in the system prompt.
 *
 * Unlike the library's `formatSkillsList`, this does NOT append
 * "→ Read \`<path>\` for full instructions" — that line steers the agent toward
 * `read_file`. Instead it points at the `skill` tool.
 * @param {Array<{name: string, description: string}>} skills - Skill catalog entries
 * @returns {string} Formatted skill list
 */
function formatSkillsList(skills) {
	if (skills.length === 0) return "(No skills available yet.)";
	return skills.map((skill) => `- **${skill.name}**: ${skill.description}`).join("\n");
}

/**
 * Return a tool's name, whether it is a tool instance or a provider object.
 * @param {object} tool - The tool
 * @returns {string | undefined} The tool name
 */
function toolName(tool) {
	if (tool && typeof tool.function === "object" && tool.function) return tool.function.name;
	return typeof tool.name === "string" ? tool.name : undefined;
}

/**
 * Build a skill-tool resolver from an array of tools or a resolver function.
 *
 * The deepagents framework resolves an `include_tools` name to the tool
 * instance(s) it names. madz passes its orchestrator tools here so a declared
 * include name can be resolved to the actual tool to disclose and gate.
 * @param {Array<object> | Function} [tools] - Tools array or resolver function
 * @returns {Function} A resolver `(name) => tool[]`
 */
function toSkillToolResolver(tools) {
	if (tools != null && !Array.isArray(tools)) {
		return tools;
	}
	const entries = tools ?? [];
	const byName = new Map(entries.map((t) => [t.name, t]));
	return (name) => (byName.has(name) ? [byName.get(name)] : []);
}

/**
 * Call a skill-tool resolver for one include name, keeping the first of each
 * tool name.
 * @param {Function} resolver - The resolver
 * @param {string} includeName - The include name
 * @param {object} [runtime] - Runtime context
 * @returns {Promise<object[]>} The resolved tools
 */
async function callSkillToolResolver(resolver, includeName, runtime) {
	const result = await resolver(includeName, runtime);
	if (!Array.isArray(result)) return [];
	const tools = new Map();
	for (const item of result) {
		if (item && typeof item.name === "string" && !tools.has(item.name)) tools.set(item.name, item);
	}
	return [...tools.values()];
}

/**
 * Return every `skill({ action: "load" })` call that names a skill declaring
 * `include_tools`, in message order.
 *
 * The deepagents framework's disclosure trigger (`findSkillReads`) keys off
 * `read_file` tool calls. madz loads skills via the `skill` tool's `load`
 * action instead, so this trigger watches `skill` tool calls with
 * `action: "load"` rather than `read_file`.
 * @param {Array<object>} messages - The conversation messages
 * @param {object} registry - The madz SkillRegistry
 * @returns {Array<{ index: number, includeNames: string[] }>} The skill loads
 */
function findSkillLoads(messages, registry) {
	const reads = [];
	if (!Array.isArray(messages)) return reads;
	messages.forEach((message, index) => {
		if (!AIMessage.isInstance(message)) return;
		for (const toolCall of message.tool_calls ?? []) {
			if (toolCall.name !== "skill") continue;
			if (toolCall.args?.action !== "load") continue;
			const skillName = toolCall.args?.name;
			if (!skillName) continue;
			const skill = registry?.get?.(skillName);
			const includeNames = skill?.includeTools ?? [];
			if (includeNames.length > 0) reads.push({ index, includeNames });
		}
	});
	return reads;
}

/**
 * Disclose the tools the loaded skills' include names produce to one model call.
 *
 * Returns the request to send, and the record of the skill tools it discloses,
 * for the tool-time gate.
 * @param {object} request - The model request
 * @param {Array<{ index: number, includeNames: string[] }>} reads - The skill loads
 * @param {Function} resolver - The skill-tool resolver
 * @returns {Promise<{ request: object, record: object }>} The disclosed request and record
 */
async function discloseSkillTools(request, reads, resolver) {
	const requestTools = new Map();
	for (const tool of request.tools ?? []) {
		const name = toolName(tool);
		if (name !== undefined) requestTools.set(name, tool);
	}
	const names = [
		...new Set(
			reads.flatMap((read) => read.includeNames.filter((name) => !requestTools.has(name))),
		),
	];
	const resolved = await Promise.all(
		names.map((name) => callSkillToolResolver(resolver, name, request.runtime)),
	);
	const disclosed = new Map();
	const record = {};
	for (let i = 0; i < names.length; i++) {
		const includeName = names[i];
		for (const tool of resolved[i]) {
			if (disclosed.has(tool.name) || requestTools.has(tool.name)) continue;
			disclosed.set(tool.name, tool);
			record[tool.name] = includeName;
		}
	}
	if (disclosed.size === 0) return { request, record };
	return {
		request: {
			...request,
			tools: [...(request.tools ?? []), ...disclosed.values()],
		},
		record,
	};
}

/**
 * Test whether a skill's SKILL.md path lives under one of the configured skill
 * sources.
 *
 * Mirrors deepagents 1.18.0's `isSkillPathInSources`: a skill is only pinned
 * when its SKILL.md is in one of the skills middleware's sources, so a
 * `skillsMetadata` entry sent in a run's input cannot pin a file outside them.
 * @param {string} skillPath - The skill's SKILL.md path (absolute)
 * @param {string[]} sources - Configured skill source paths
 * @param {string} cwd - Project working directory (for resolving relative sources)
 * @returns {boolean} Whether the skill path is under a configured source
 */
function isSkillPathInSources(skillPath, sources, cwd) {
	if (!skillPath) return false;
	const normalized = skillPath.replace(/\/+$/, "");
	return sources.some((source) => {
		// Sources may be relative (e.g. "skills/") while the skill path is
		// absolute. Resolve relative sources against the project cwd so the
		// comparison is apples-to-apples.
		const src = resolve(cwd, source).replace(/\/+$/, "");
		return normalized === src || normalized.startsWith(`${src}/`);
	});
}

/**
 * Canonicalize and validate an absolute path before permission checking.
 *
 * Mirrors deepagents' `validatePath`: drops empty and `.` segments, rejects
 * non-absolute paths and paths containing `..` or `~`.
 * @param {string} raw - The raw path
 * @returns {string} The canonical absolute path
 */
function canonicalizePath(raw) {
	if (typeof raw !== "string" || raw.length === 0) return raw;
	if (!raw.startsWith("/")) return raw;
	const segments = raw.split("/").filter((s) => s.length > 0 && s !== ".");
	if (segments.includes("..") || segments.includes("~")) return raw;
	return `/${segments.join("/")}`;
}

/**
 * Test whether a path matches a glob pattern, mirroring deepagents'
 * `globMatch` (micromatch with `dot: true`).
 * @param {string} path - The absolute path
 * @param {string} pattern - The glob pattern
 * @returns {boolean} Whether the path matches
 */
function globMatch(path, pattern) {
	return micromatch.isMatch(path, pattern, { dot: true });
}

/**
 * Evaluate filesystem permission rules against an operation and path.
 *
 * First-match-wins with a permissive default, mirroring deepagents'
 * `decidePathAccess`. A rule whose `operations` includes the operation and
 * whose `paths` glob-match the target path determines the outcome.
 * @param {Array<{operations: string[], paths: string[], mode?: string}>} rules - Permission rules
 * @param {string} operation - The operation (e.g. "read")
 * @param {string} path - The absolute target path
 * @returns {string} "allow" or "deny"
 */
function decidePathAccess(rules, operation, path) {
	for (const rule of rules) {
		if (!rule.operations.includes(operation)) continue;
		if (rule.paths.some((pattern) => globMatch(path, pattern))) return rule.mode ?? "allow";
	}
	return "allow";
}

/**
 * Resolve the permissions a disclosed skill tool requires.
 *
 * Resolution order: the disclosing skill's declared `permissions` frontmatter
 * first, then the built-in tool permission map for known tools. A requirement
 * containing a name outside the known permission set is unresolvable (fail
 * closed), as is a tool with no resolvable requirement at all.
 * @param {object | null} skill - The disclosing skill's registry entry
 * @param {string} toolName - The disclosed tool's name
 * @returns {{ resolved: boolean, permissions: string[] }} The resolved requirement
 */
function resolveToolPermissions(skill, toolName) {
	const declared = skill?.metadata?.permissions;
	const candidate =
		Array.isArray(declared) && declared.length > 0 ? declared : TOOL_PERMISSIONS[toolName];
	if (!Array.isArray(candidate) || candidate.length === 0)
		return { resolved: false, permissions: [] };
	const known = new Set(Object.values(TOOL_PERMISSIONS).flat());
	const valid = candidate.every((permission) => known.has(permission));
	return { resolved: valid, permissions: valid ? [...candidate] : [] };
}

/**
 * Create the replacement `SkillsMiddleware`.
 *
 * Displaces deepagents' auto-created `SkillsMiddleware` via same-name merge in
 * `mergeMiddlewareStack` (the same mechanism the eviction-ceiling middleware
 * uses). It injects a prompt that directs the agent to the `skill` tool rather
 * than `read_file`, and it loads skill metadata from madz's already-discovered
 * `SkillRegistry` instead of re-reading the backend.
 *
 * It also restores the framework's `include_tools` disclosure affordance: when
 * a skill declaring `include_tools` is loaded via the `skill` tool's `load`
 * action, the declared tools are disclosed to the next model call and gated at
 * call time via `wrapToolCall`.
 *
 * @param {Object} options - Middleware options
 * @param {Object} options.registry - madz `SkillRegistry` instance (already discovered)
 * @param {string[]} options.sources - Skill source paths (for the locations section)
 * @param {Array<object> | Function} [options.tools] - Tools array or resolver for `include_tools` disclosure
 * @param {Array<{operations: string[], paths: string[], mode?: string}>} [options.permissions] - Filesystem permission rules applied when pinning a skill
 * @param {string[]} [options.sandboxPermissions] - Enabled sandbox capability permissions (e.g. "network:outbound") enforced on disclosed skill tools. Empty allows all.
 * @returns {Object} The middleware
 */
export function createSkillsMiddleware(options = {}) {
	const {
		registry,
		sources = [],
		tools = [],
		permissions = [],
		sandboxPermissions = [],
		cwd = process.cwd(),
	} = options;
	const skillToolResolver = toSkillToolResolver(tools);

	return createMiddleware({
		name: "SkillsMiddleware",
		stateSchema: new StateSchema({
			skillsMetadata: skillsMetadataValue,
			files: filesValue,
			pinnedSkills: pinnedSkillsValue,
			_skillToolsDisclosed: new ReducedValue(z.record(z.string(), z.string()).optional(), {
				reducer: (_previous, next) => next,
			}),
		}),
		async beforeModel(state) {
			const pinnedNames = state.pinnedSkills ?? [];
			if (pinnedNames.length === 0) return;
			const messages = [];
			for (const name of pinnedNames) {
				const skill = registry?.get?.(name);
				const body = await registry?.getSkillBody?.(name);
				if (!body) continue;
				// Restrict pinning to skills whose SKILL.md is in one of the
				// configured sources, mirroring deepagents 1.18.0 (#1163): a
				// `skillsMetadata` entry sent in a run's input cannot pin a
				// file outside the middleware's sources.
				const skillPath = skill?.path || skill?.metadata?._path || "";
				if (!isSkillPathInSources(skillPath, sources, cwd)) continue;
				// Gate pinned skills by the filesystem read permission rules,
				// mirroring deepagents 1.18.0: a skill is pinned only if
				// `read_file` could read its SKILL.md. When no rules are
				// configured, access is permissive (allowed).
				if (
					skillPath &&
					decidePathAccess(permissions, "read", canonicalizePath(skillPath)) === "deny"
				) {
					continue;
				}
				messages.push(
					new HumanMessage({
						content: body,
						additional_kwargs: { lc_source: "pinned_skill", skill: { path: name } },
					}),
				);
			}
			return {
				...(messages.length > 0 && { messages }),
				pinnedSkills: new Overwrite([]),
			};
		},
		async wrapModelCall(request, handler) {
			const catalog = registry?.getCatalog?.() ?? [];
			const skillsLocations = formatSkillsLocations(sources);
			const skillsList = formatSkillsList(catalog);
			const skillsSection = SKILLS_SYSTEM_PROMPT.replace(
				"{skills_locations}",
				skillsLocations,
			).replace("{skills_list}", skillsList);

			const newSystemMessage = request.systemMessage.concat(skillsSection);
			const prompted = {
				...request,
				systemMessage: newSystemMessage,
			};

			const reads = findSkillLoads(request.messages, registry);
			const { request: disclosed, record } =
				reads.length === 0
					? { request: prompted, record: {} }
					: await discloseSkillTools(prompted, reads, skillToolResolver);

			const response = await handler(disclosed);
			const stored = request.state?._skillToolsDisclosed;
			if (Object.keys(stored ?? {}).length === 0 && Object.keys(record).length === 0)
				return response;
			if (typeof response === "object" && response !== null && "structuredResponse" in response)
				return response;
			return new Command({ update: { _skillToolsDisclosed: record } });
		},
		async wrapToolCall(request, handler) {
			if (request.tool !== undefined) return handler(request);
			const name = request.toolCall.name;
			const record = request.state?._skillToolsDisclosed ?? {};
			const includeName = Object.hasOwn(record, name) ? record[name] : undefined;
			if (includeName === undefined) return handler(request);
			const tool = (
				await callSkillToolResolver(skillToolResolver, includeName, request.runtime)
			).find((candidate) => candidate.name === name);
			if (tool === undefined) {
				logger.warn(
					`Skill tool '${name}' was disclosed via '${includeName}', but the resolver no longer returns it`,
				);
				return handler(request);
			}
			// Enforce the enabled sandbox capability permissions on every
			// invocation (never cached at disclosure time), failing closed when
			// the requirement cannot be resolved and the list is non-empty.
			if (sandboxPermissions.length > 0) {
				const enabled = new Set(sandboxPermissions);
				const skill = registry?.get?.(includeName) ?? null;
				const { resolved, permissions: required } = resolveToolPermissions(skill, name);
				if (!resolved) {
					logger.warn(
						`Skill tool '${name}' has no resolvable permission requirement; refusing (fail closed)`,
					);
					return new ToolMessage({
						content: `Permission denied: skill tool '${name}' has no resolvable permission requirement and was refused.`,
						tool_call_id: request.toolCall.id ?? "",
						name,
						status: "error",
					});
				}
				const missing = required.filter((permission) => !enabled.has(permission));
				if (missing.length > 0) {
					return new ToolMessage({
						content: `Permission denied: skill tool '${name}' requires '${missing.join(", ")}', which is not enabled.`,
						tool_call_id: request.toolCall.id ?? "",
						name,
						status: "error",
					});
				}
			}
			return handler({
				...request,
				tool,
			});
		},
	});
}
