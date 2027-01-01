# Design: call-limits-middleware

## Overview

Add a `callLimits` config section and conditionally register `modelCallLimitMiddleware` / `toolCallLimitMiddleware` from the `langchain` package on the orchestrator's middleware stack.

## Architecture

### New Files

| File | Purpose |
|------|---------|
| `src/config/schemas/callLimits.js` | Zod schema for the `callLimits` section |
| `tests/unit/config/schemas/callLimits.test.js` | Schema unit tests |
| `tests/unit/agent/callLimitsMiddleware.test.js` | Middleware registration logic tests |

### Modified Files

| File | Change |
|------|--------|
| `src/config/schemas/index.js` | Export `CallLimitsSchema` |
| `src/config/config.js` | Add `callLimits` to `ConfigSchema`, import schema |
| `config.yaml` | Add `callLimits: {}` section |
| `src/agent/deepAgents.js` | Import middleware factories, conditionally register |
| `package.json` | Add `langchain` as explicit dependency |

## Detailed Design

### 1. Schema (`src/config/schemas/callLimits.js`)

```javascript
import { z } from "zod";

export const CallLimitsSchema = z
  .object({
    modelRunLimit: z.number().int().positive().optional(),
    modelThreadLimit: z.number().int().positive().optional(),
    toolRunLimit: z.number().int().positive().optional(),
    toolThreadLimit: z.number().int().positive().optional(),
  })
  .strict()
  .default({});
```

Pattern follows `loopDetection.js`: strict object, `.default({})`, JSDoc comment.

### 2. Config Integration

In `src/config/config.js`:
- Import `CallLimitsSchema` from `./schemas/callLimits.js`
- Add `callLimits: CallLimitsSchema.default({})` to `ConfigSchema`
- Re-export `CallLimitsSchema` for backward compatibility

In `src/config/schemas/index.js`:
- Add `export { CallLimitsSchema } from "./callLimits.js";`

In `config.yaml`:
- Add `callLimits: {}` (documents the section exists; empty = no limits)

### 3. Middleware Registration (`src/agent/deepAgents.js`)

Import at the top:
```javascript
import { modelCallLimitMiddleware, toolCallLimitMiddleware } from "langchain";
```

After the existing middleware array is built (around line 665), compute the call-limit middleware conditionally:

```javascript
const callLimits = config.callLimits || {};
const hasCheckpointer = !!checkpointer;

// Model call limit middleware
const modelLimitOpts = {};
if (typeof callLimits.modelRunLimit === "number") modelLimitOpts.runLimit = callLimits.modelRunLimit;
if (hasCheckpointer && typeof callLimits.modelThreadLimit === "number") {
  modelLimitOpts.threadLimit = callLimits.modelThreadLimit;
}
const modelCallLimit = Object.keys(modelLimitOpts).length > 0
  ? modelCallLimitMiddleware(modelLimitOpts)
  : null;

// Tool call limit middleware
const toolLimitOpts = {};
if (typeof callLimits.toolRunLimit === "number") toolLimitOpts.runLimit = callLimits.toolRunLimit;
if (hasCheckpointer && typeof callLimits.toolThreadLimit === "number") {
  toolLimitOpts.threadLimit = callLimits.toolThreadLimit;
}
const toolCallLimit = Object.keys(toolLimitOpts).length > 0
  ? toolCallLimitMiddleware(toolLimitOpts)
  : null;
```

Then in the `middleware: [...]` array, insert after `summarizationMiddleware`:
```javascript
...(modelCallLimit ? [modelCallLimit] : []),
...(toolCallLimit ? [toolCallLimit] : []),
```

Position: after summarization (counts post-compaction calls), before copilotRetry and tokenBudget (which must remain innermost).

### 4. Dependency

Add `"langchain": "^1.6.4"` to `package.json` dependencies (matching deepagents' peer dep range).

## Trade-offs

- **Direct import from `langchain`**: No wrapper. The middleware factories are stable, well-typed, and the library is already a peer dep. A wrapper adds indirection with no benefit.
- **Thread limit gate**: Without a checkpointer, thread state resets each run, making `threadLimit` meaningless. Gating prevents operator confusion.
- **Position in stack**: Placing call-limit middleware after summarization ensures it counts the actual model calls the agent makes (post-compaction). Placing it before token-budget ensures the budget middleware still observes the final request for rate-limiting purposes.