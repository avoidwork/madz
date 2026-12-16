import { z } from "zod";

/**
 * Rate-limit configuration shared across providers.
 * @type {z.ZodObject}
 */
export const RateLimitSchema = z.object({
	requestsPerMinute: z.number().int().positive().default(60),
	maxRetries: z.number().int().min(0).max(10).default(6),
	maxConcurrency: z.number().int().min(1).optional(),
	maxTokensMinute: z.number().int().min(0).default(0),
});

const OpenAICredentialsSchema = z.object({
	// Optional: local OpenAI-compatible servers (Ollama, vLLM, LiteLLM, LM
	// Studio, llama.cpp) need no API key. When absent, a non-secret placeholder
	// is substituted so the OpenAI SDK's credential check passes; local
	// endpoints ignore the Authorization header.
	apiKey: z.string().min(1).optional().default("not-needed"),
});

const OpenRouterCredentialsSchema = z.object({
	apiKey: z.string().optional().default(""),
});

const FalCredentialsSchema = z.object({
	apiKey: z.string().optional().default(""),
});

const SearXNGSearchSchema = z.object({
	url: z.string().optional().default(""),
});

const BingSearchSchema = z.object({
	apiKey: z.string().optional().default(""),
});

const TavilySearchSchema = z.object({
	apiKey: z.string().optional().default(""),
});

const ExaSearchSchema = z.object({
	apiKey: z.string().optional().default(""),
});

const BraveSearchSchema = z.object({
	apiKey: z.string().optional().default(""),
});

const FirecrawlSearchSchema = z.object({
	apiKey: z.string().optional().default(""),
});

const CustomSearchSchema = z.object({
	url: z.string().optional().default(""),
	method: z.string().optional().default(""),
	body: z.string().optional().default(""),
	headers: z.string().optional().default(""),
	queryKey: z.string().optional().default(""),
	titleField: z.string().optional().default(""),
	urlField: z.string().optional().default(""),
	descriptionField: z.string().optional().default(""),
	apiKey: z.string().optional().default(""),
});

const DuckDuckGoSearchSchema = z.object({
	region: z.string().optional().default(""),
	safeSearch: z.enum(["0", "1", "2"]).optional().default("0"),
	time: z.enum(["", "d", "w", "m", "y"]).optional().default(""),
	baseUrl: z.string().url().optional().default("https://html.duckduckgo.com/html/"),
});

/**
 * Search provider configuration, one entry per supported backend.
 * @type {z.ZodObject}
 */
export const SearchConfigSchema = z.object({
	duckduckgo: DuckDuckGoSearchSchema.default({}),
	searxng: SearXNGSearchSchema.default({}),
	bing: BingSearchSchema.default({}),
	custom: CustomSearchSchema.default({}),
	tavily: TavilySearchSchema.default({}),
	exa: ExaSearchSchema.default({}),
	brave: BraveSearchSchema.default({}),
	firecrawl: FirecrawlSearchSchema.default({}),
});

const ReasoningConfigSchema = z
	.object({
		effort: z.enum(["low", "medium", "high"]).default("medium"),
	})
	.default({ effort: "medium" });

/**
 * OpenAI-compatible provider configuration.
 * @type {z.ZodObject}
 */
export const OpenaiProviderConfigSchema = z.object({
	type: z.literal("openai").default("openai"),
	enabled: z.boolean().default(true),
	base_url: z.string().url().default("https://api.openai.com/v1"),
	model: z.string().min(1),
	// Default to a parsed empty object (not a raw literal) so zod applies the
	// inner apiKey default — .default({}) would bypass inner field defaults.
	credentials: OpenAICredentialsSchema.default(() => OpenAICredentialsSchema.parse({})),
	temperature: z.number().min(0).max(2).default(0.4),
	maxTokens: z.number().int().min(-1).default(-1),
	contextWindow: z.number().int().positive().default(128000),
	reasoning: ReasoningConfigSchema,
	rateLimit: RateLimitSchema.default({ requestsPerMinute: 60 }),
});

/**
 * GitHub Copilot provider configuration.
 * @type {z.ZodObject}
 */
export const CopilotProviderConfigSchema = z.object({
	type: z.literal("github-copilot").default("github-copilot"),
	enabled: z.boolean().default(true),
	base_url: z.string().url().default("https://api.githubcopilot.com"),
	model: z.string().min(1),
	enterpriseUrl: z.string().url().optional(),
	temperature: z.number().min(0).max(2).default(0.4),
	maxTokens: z.number().int().min(-1).default(-1),
	contextWindow: z.number().int().positive().default(128000),
	reasoning: ReasoningConfigSchema,
	rateLimit: RateLimitSchema.default({ requestsPerMinute: 60 }),
});

/**
 * Azure OpenAI provider configuration.
 * @type {z.ZodObject}
 */
export const AzureProviderConfigSchema = z.object({
	type: z.literal("azure-openai").default("azure-openai"),
	enabled: z.boolean().default(true),
	model: z.string().min(1),
	endpoint: z
		.string()
		.url()
		.optional()
		.refine((v) => v === undefined || v.startsWith("https://"), {
			message: "endpoint must be an https URL",
		}),
	apiVersion: z.string().optional(),
	temperature: z.number().min(0).max(2).default(0.4),
	maxTokens: z.number().int().min(-1).default(-1),
	contextWindow: z.number().int().positive().default(128000),
	reasoning: ReasoningConfigSchema,
	rateLimit: RateLimitSchema.default({ requestsPerMinute: 60 }),
});

/**
 * AWS Bedrock provider configuration.
 * @type {z.ZodObject}
 */
export const BedrockProviderConfigSchema = z.object({
	type: z.literal("bedrock").default("bedrock"),
	enabled: z.boolean().default(true),
	model: z.string().min(1),
	region: z.string().min(1).optional(),
	applicationInferenceProfile: z.string().min(1).optional(),
	temperature: z.number().min(0).max(2).default(0.4),
	maxTokens: z.number().int().min(-1).default(-1),
	contextWindow: z.number().int().positive().default(200000),
	rateLimit: RateLimitSchema.default({ requestsPerMinute: 60 }),
});

const _OpenrouterProviderConfigSchema = z.object({
	model: z.string().optional().default("openrouter/auto"),
	credentials: OpenRouterCredentialsSchema,
});

const _FalProviderConfigSchema = z.object({
	enabled: z.boolean().default(false),
	model: z.string().optional().default("fal-ai/flux"),
	credentials: FalCredentialsSchema,
});

/**
 * Root providers map, keyed by provider name. Passthrough allows custom
 * provider keys to be configured without failing validation.
 * @type {z.ZodObject}
 */
export const ProvidersSchema = z
	.object({
		azure: AzureProviderConfigSchema.optional(),
		bedrock: BedrockProviderConfigSchema.optional(),
		copilot: CopilotProviderConfigSchema.optional(),
		fal: _FalProviderConfigSchema.optional(),
		openai: OpenaiProviderConfigSchema.optional(),
	})
	.passthrough();

// --- Email Provider Config Schemas ---

export const GmailProviderSchema = z.object({
	type: z.literal("gmail").default("gmail"),
	userId: z.string().nullable().default("me"),
	fromAddress: z.string().nullable().default(""),
});

/**
 * Microsoft Graph email provider configuration.
 * @type {z.ZodObject}
 */
export const GraphProviderSchema = z.object({
	type: z.literal("graph").default("graph"),
	userId: z.string().nullable().default("me"),
});

/**
 * IMAP/SMTP email provider configuration.
 * @type {z.ZodObject}
 */
export const ImapProviderSchema = z.object({
	type: z.literal("imap").default("imap"),
	imapHost: z.string().nullable().default("imap.gmail.com"),
	imapPort: z.number().int().positive().default(993),
	imapSecure: z.boolean().nullable().default(true),
	smtpHost: z.string().nullable().default(""),
	smtpPort: z.number().int().positive().default(587),
});

/**
 * Discriminated union of email provider configs, keyed by `type`.
 * @type {z.ZodDiscriminatedUnion}
 */
export const EmailProviderSchema = z.discriminatedUnion("type", [
	GmailProviderSchema,
	GraphProviderSchema,
	ImapProviderSchema,
]);

/**
 * Email tool configuration section.
 * @type {z.ZodObject}
 */
export const EmailConfigSchema = z.object({
	provider: EmailProviderSchema.default({ type: "gmail" }),
});

// --- Calendar Provider Config Schemas ---

const _GoogleCalendarCredentialsSchema = z.object({
	apiKey: z.string().optional().default(""),
	serviceAccountKey: z.string().optional().default(""),
	serviceAccountEmail: z.string().optional().default(""),
	impersonateEmail: z.string().optional().default(""),
});

const GoogleCalendarConfigSchema = z.object({
	apiKey: z.string().optional().default(""),
	serviceAccountKey: z.string().optional().default(""),
	serviceAccountEmail: z.string().optional().default(""),
	impersonateEmail: z.string().optional().default(""),
	rateLimit: RateLimitSchema.default({ requestsPerMinute: 60 }),
});

const _MsGraphCredentialsSchema = z.object({
	tenantId: z.string().optional().default(""),
	clientId: z.string().optional().default(""),
	clientSecret: z.string().optional().default(""),
	delegatedUser: z.string().optional().default(""),
});

const MsGraphConfigSchema = z.object({
	tenantId: z.string().optional().default(""),
	clientId: z.string().optional().default(""),
	clientSecret: z.string().optional().default(""),
	rateLimit: RateLimitSchema.default({ requestsPerMinute: 60 }),
});

/**
 * Calendar tool configuration section.
 * @type {z.ZodObject}
 */
export const CalendarConfigSchema = z.object({
	active: z.enum(["google", "msgraph"]).optional(),
	google: GoogleCalendarConfigSchema.default({}),
	msgraph: MsGraphConfigSchema.default({}),
});
