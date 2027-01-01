# dynamic-system-prompt Specification

## Purpose

Provides per-run system prompt rebuilding with input-declared caching, validation, and error propagation for the madz agent middleware chain.

## Requirements

### Requirement: Prompt Rebuilding

The middleware SHALL rebuild the system prompt before each model call by invoking the declared `build` function with the current agent state and runtime context.

#### Scenario: Prompt rebuilt on input change

Given a middleware with `inputs: ["project"]` and a builder that returns `"Project: " + state.project`
When the state's `project` changes from "alpha" to "beta"
Then the next model call carries the prompt "Project: beta"

### Requirement: Input-Declared Caching

The middleware SHALL cache the rendered prompt and rebuild only when a value in the declared `inputs` array changes between consecutive model calls. Comparison SHALL be shallow equality (`===`) on each declared key.

#### Scenario: Prompt cached when inputs unchanged

Given a middleware with `inputs: ["project"]` and a builder that increments a counter
When two consecutive model calls occur with the same `project` value
Then the builder is called only once (the counter is 1)

### Requirement: Validation — Empty String

The middleware SHALL reject a builder return value that is an empty string (after trimming) by throwing an error with a descriptive message. The rejected prompt SHALL NOT be sent to the model.

#### Scenario: Empty string rejected

Given a builder that returns `""`
When the middleware processes the return value
Then it throws an error containing "empty" or "must not be empty"

### Requirement: Validation — Non-String

The middleware SHALL reject a builder return value that is not a string by throwing an error with a descriptive message. The rejected prompt SHALL NOT be sent to the model.

#### Scenario: Non-string rejected

Given a builder that returns `42`
When the middleware processes the return value
Then it throws an error containing "string" or "must return a string"

### Requirement: Error Propagation

If the builder function throws, the middleware SHALL propagate the error without caching. The next model call SHALL re-invoke the builder (no stale prompt is used).

#### Scenario: Builder exception propagates

Given a builder that throws `new Error("build failed")`
When the middleware invokes the builder
Then the error propagates to the caller and no prompt is cached

#### Scenario: Builder exception does not poison cache

Given a middleware where the builder throws on the first call but succeeds on the second
When two model calls occur
Then the first call throws and the second call succeeds with the new prompt

### Requirement: Cache Isolation

Each middleware instance SHALL maintain its own cache. The cache SHALL NOT be shared across instances, threads, or users.

#### Scenario: Cache not shared across instances

Given two middleware instances with different builders
When both are invoked
Then each maintains an independent cache

### Requirement: Middleware Identity

The middleware SHALL be named `DynamicSystemPromptMiddleware` to align with the langchain convention.

#### Scenario: Correct middleware name

Given the factory is called
When the middleware is inspected
Then its name is "DynamicSystemPromptMiddleware"
