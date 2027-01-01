import { StateGraph, Annotation } from "@langchain/langgraph";

/**
 * Fixture: a LangGraph state graph export used by the compiled-graphs tests.
 * The graph echoes its input through a single pass-through node.
 */
const EchoState = Annotation.Root({
	input: Annotation({ reducer: (_, next) => next, default: () => "" }),
	output: Annotation({ reducer: (_, next) => next, default: () => "" }),
});

const builder = new StateGraph(EchoState)
	.addNode("echo", async (state) => ({ output: state.input }))
	.addEdge("__start__", "echo")
	.addEdge("echo", "__end__");

export const echoGraph = builder.compile();
export const echoStateGraph = builder;
