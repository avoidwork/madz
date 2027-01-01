# langgraph-deployment Specification

## Purpose

Defines the `langgraph.json` deployment descriptor and its graph factory contract, enabling madz agents to be deployed to LangGraph Platform or compatible self-hosted servers using the standard LangGraph deployment tooling.

## Requirements

### Requirement: Deployment descriptor exists and is valid

The project SHALL provide a `langgraph.json` deployment descriptor at the project root. The file MUST be valid JSON and MUST declare the keys `dependencies`, `graphs`, and `env`. `dependencies` MUST include the project itself (`"."`) so deployment tooling installs the local package.

#### Scenario: Descriptor parses and declares required keys

- **WHEN** the descriptor file is read and parsed as JSON
- **THEN** parsing succeeds and the parsed object contains `dependencies`, `graphs`, and `env` keys

#### Scenario: Project is declared as a dependency

- **WHEN** the `dependencies` array is inspected
- **THEN** it contains `"."`, referencing the project itself

### Requirement: Graph entry point resolves to the orchestrator factory

The descriptor's `graphs` map SHALL declare the madz orchestrator as a graph entry point whose path resolves to a module within the project that exports an async factory function. Invoking the factory MUST return the compiled orchestrator agent produced by the existing orchestrator construction path.

#### Scenario: Declared graph path resolves to an existing module

- **WHEN** the graph entry's module path is resolved relative to the project root
- **THEN** the referenced module file exists and exports the declared factory function

#### Scenario: Factory errors propagate

- **WHEN** orchestrator construction fails (e.g. no enabled provider is configured)
- **THEN** the factory rejects with the underlying error; the error is not swallowed or replaced

### Requirement: Environment variables are declared as references only

The descriptor's `env` section SHALL declare the environment variables required at deployment (provider credentials such as `OPENAI_API_KEY`). Every declared value MUST be an empty string — actual values come from the deployment environment only. No secret values MAY be committed in the descriptor.

#### Scenario: No secrets committed

- **WHEN** every value in the descriptor's `env` section is inspected
- **THEN** each value is an empty string

#### Scenario: Required provider credential declared

- **WHEN** the `env` section is inspected
- **THEN** it contains an entry for `OPENAI_API_KEY`, matching the environment variable the configuration loader already maps to the provider credential

### Requirement: Local development workflow is available and documented

The project SHALL provide the LangGraph deployment CLI as a development dependency so the standard local development workflow (`langgraph dev`) can load the descriptor. The deployment workflow and required environment variables SHALL be documented in the project's contribution guide.

#### Scenario: Deployment CLI available as dev dependency

- **WHEN** the project manifest's `devDependencies` is inspected
- **THEN** it contains the LangGraph deployment CLI package

#### Scenario: Workflow documented

- **WHEN** the contribution guide is read
- **THEN** it contains a section describing the LangGraph Platform deployment workflow and its environment variable prerequisites
