# madz Documentation

The documentation for the madz AI harness. This directory is organized for readers from novice to advanced — no prior knowledge is assumed, but each document tells you what it assumes.

## Where to Start

| If you want to...                                                        | Read this                                             |
| ------------------------------------------------------------------------ | ----------------------------------------------------- |
| **Get madz running** (Docker, config, first conversation)                | [TUTORIAL.md](./TUTORIAL.md)                          |
| **Configure it** (LLM provider, decision model, projects, vector search) | [GETTING_STARTED.md](./GETTING_STARTED.md)            |
| **Run it in Docker / set env vars**                                      | [DOCKER.md](./DOCKER.md)                              |
| **Look up a feature, tool, or agent**                                    | [FEATURES.md](./FEATURES.md)                          |
| **Use the Poppy (Personal Agent Protocol) integration**                  | [POPPY.md](./POPPY.md)                                |
| **Look up a config key**                                                 | [CONFIGURATION.md](./CONFIGURATION.md)                |
| **Set up for development / write skills**                                | [DEVELOPMENT.md](./DEVELOPMENT.md)                    |
| **Look up a bundled skill**                                              | [SKILLS.md](./SKILLS.md)                              |
| **See the languages madz supports**                                      | [LANGUAGES.md](./LANGUAGES.md)                        |
| **Run the software factory** (issue → release pipeline)                  | [SOFTWARE_FACTORY.md](./SOFTWARE_FACTORY.md)          |
| **Understand the architecture** (how subsystems fit together)            | [OVERVIEW.md](./OVERVIEW.md)                          |
| **Trace how the code actually runs** (call chains, data flows)           | [FLOWS.md](./FLOWS.md)                                |
| **Understand the terminal interface**                                    | [TUI.md](./TUI.md) and [TUI_FLOWS.md](./TUI_FLOWS.md) |
| **Understand streaming and segment coalescing**                          | [STREAMING.md](./STREAMING.md)                        |
| **Understand the web/AG-UI streaming layer**                             | [WEB_STREAMING.md](./WEB_STREAMING.md)                |
| **Look up every web server route (HTTP + WebSocket)**                    | [WEB_STREAMING.md](./WEB_STREAMING.md#web-server-routes) |
| **Understand semantic code search**                                      | [VECTOR_SEARCH.md](./VECTOR_SEARCH.md)                |
| **Plug in a custom filesystem backend**                                  | [BACKENDS.md](./BACKENDS.md)                          |
| **Write code that follows the conventions**                              | [CODE_STYLE.md](./CODE_STYLE.md)                      |
| **Understand the security posture**                                      | [THREAT_MODEL.md](./THREAT_MODEL.md)                  |
| **Look up a term**                                                       | [GLOSSARY.md](./GLOSSARY.md)                          |

## Document Map

| Document                                   | Audience                | Assumes          | Covers                                                                                |
| ------------------------------------------ | ----------------------- | ---------------- | ------------------------------------------------------------------------------------- |
| [TUTORIAL.md](./TUTORIAL.md)               | Novice → Advanced       | Nothing          | Setup, config, first conversation, working on projects, daily usage, troubleshooting  |
| [GETTING_STARTED.md](./GETTING_STARTED.md) | Novice → Intermediate   | Docker           | Configuration decisions: LLM provider, decision model, project context, vector search |
| [DOCKER.md](./DOCKER.md)                   | Operator                | Docker           | Building, running, SSH, environment variables                                         |
| [FEATURES.md](./FEATURES.md)               | All                     | Nothing          | Providers, agents, tools, MCP, skills, memory, sandbox, vector search, cron           |
| [POPPY.md](./POPPY.md)                     | All                     | Nothing          | Poppy (Personal Agent Protocol) integration, configuration, and usage examples         |
| [CONFIGURATION.md](./CONFIGURATION.md)     | Operator                | Nothing          | `config.yaml` reference, logging, status bar, summarization                           |
| [DEVELOPMENT.md](./DEVELOPMENT.md)         | Contributor             | Node.js          | Testing, setup, extending skills, directory layout                                    |
| [SKILLS.md](./SKILLS.md)                   | All                     | Nothing          | The bundled skills shipped in `.skills/`                                              |
| [LANGUAGES.md](./LANGUAGES.md)             | All                     | Nothing          | The languages madz supports, their toolchains, and how auditing works                 |
| [SOFTWARE_FACTORY.md](./SOFTWARE_FACTORY.md) | Novice → Advanced     | Docker           | The issue → release pipeline, running it from GitHub issues, mounting projects, scheduling |
| [OVERVIEW.md](./OVERVIEW.md)               | Intermediate → Advanced | TUTORIAL         | Architecture, subsystems, data flows                                                  |
| [FLOWS.md](./FLOWS.md)                     | Advanced                | OVERVIEW         | Call chains and data flows for every primary code path                                |
| [TUI.md](./TUI.md)                         | Intermediate → Advanced | React, Ink       | TUI design blueprint, current implementation, proposed features                       |
| [TUI_FLOWS.md](./TUI_FLOWS.md)             | Advanced                | OVERVIEW, TUI.md | TUI component interactions and call chains                                            |
| [STREAMING.md](./STREAMING.md)             | Intermediate → Advanced | OVERVIEW         | Streaming event → segment mapping and coalescing                                      |
| [WEB_STREAMING.md](./WEB_STREAMING.md)     | Intermediate → Advanced | OVERVIEW, STREAMING | AG-UI server, web stream adapter, sandbox API, consolidated web server routes reference, PWA policy, reconnect tokens        |
| [VECTOR_SEARCH.md](./VECTOR_SEARCH.md)     | Intermediate → Advanced | OVERVIEW         | Semantic code search, indexing, configuration                                         |
| [BACKENDS.md](./BACKENDS.md)               | Contributor             | Node.js          | BackendProtocolV2 interface, custom backend registration, security model              |
| [CODE_STYLE.md](./CODE_STYLE.md)           | Contributor             | Node.js          | Coding conventions, testing, git workflow                                             |
| [THREAT_MODEL.md](./THREAT_MODEL.md)       | Advanced                | OVERVIEW         | Assets, trust boundaries, attack vectors, mitigations                                 |
| [GLOSSARY.md](./GLOSSARY.md)               | All                     | Nothing          | Shared vocabulary across all documents                                                |

## Conventions

- **Status badges** in design documents (e.g., `✅ Implemented`, `🔶 Proposed`, `⚠️ Debt`) distinguish what exists from what is imagined. A document without a badge is a mix — cross-check against the source before relying on it.
- **Cross-references** use relative links (`./FILE.md`). The [GLOSSARY.md](./GLOSSARY.md) defines terms used across documents.
- **Accuracy:** These documents are maintained against the source. If a document and the code disagree, the code is the source of truth — update the document.
