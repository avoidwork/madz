import { createDeepAgent } from "deepagents";
import { ChatOpenAI } from "@langchain/openai";
import { MCPAdapter } from "@langchain/mcp-adapters";

const adapter = new MCPAdapter({
  servers: {
    // Remote Streamable HTTP server
    docs: {
      url: "https://docs.langchain.com/mcp",
    },
    // Local stdio server
    math: {
      transport: "stdio",
      command: "npx",
      args: ["-y", "@modelcontextprotocol/server-everything"],
    },
  },
});

try {
  const tools = await adapter.listTools();

  const agent = createDeepAgent({
    model: new ChatOpenAI({ model: "gpt-4.1-mini" }),
    tools,
    systemPrompt: "You are a helpful research assistant.",
  });

  const result = await agent.invoke({
    messages: [{ role: "user", content: "Check the docs for memory setup." }],
  });

  console.log(result.messages.at(-1)?.content);
} finally {
  await adapter.close();
}

