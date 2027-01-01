/**
 * Fixture: an already-compiled runnable export used by the compiled-graphs
 * tests. Duck-typed by the presence of `.invoke()` — the loader accepts it
 * as-is without recompilation.
 */
export const echoRunnable = {
	invoke: async (input) => ({ output: input }),
};
