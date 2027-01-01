/**
 * Fixture: a module that does NOT export the expected graph variable. The
 * loader must skip the entry with a warning when the named export is absent.
 */
export const somethingElse = { invoke: async () => ({}) };
