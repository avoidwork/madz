# Contributing to Madz

Thanks for your interest in contributing! This document covers how to get started, development workflow, and project conventions.

---

## Getting Started

### Prerequisites

- **Node.js** 20+
- **npm** (included with Node.js)
- An LLM provider API key (e.g., `OPENAI_API_KEY`)

### Installation

```bash
git clone https://github.com/avoidwork/madz.git
cd madz
npm install
```

### Running Tests

```bash
npm run test          # Run all tests
npm run coverage      # Generate coverage report (100% enforced)
npm run fix           # Auto-fix lint and format code
npm run lint          # Check lint and formatting
```

The pre-commit hook runs `oxfmt`, `oxlint`, tests, and coverage. A commit will fail if any gate does not pass.

---

## Development Workflow

### 1. Branching

```bash
git checkout -b feat/<short-desc>    # for new features
# or
git checkout -b fix/<short-desc>     # for bug fixes
```

- Never commit directly to `main`
- Always create a feature branch first, then open a PR targeting `main`
- Branch naming convention: `feat/…`, `fix/…`, `docs/…`

### 2. Code Changes

1. Implement your changes
2. Write or update tests in `tests/unit/` or `tests/integration/`
3. Run `npm run test` and `npm run coverage` locally before committing
4. Ensure 100% code coverage — the pre-commit hook enforces this

### 3. Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
feat: add file upload endpoint with whitelist validation
fix: correct JWT audience claim validation
docs: update contributing guide
test: add unit tests for config loader
chore: pin dependencies in package.json
```

### 4. Pull Requests

1. Push your feature branch: `git push origin feat/<short-desc>`
2. Open a PR targeting `main`
3. Fill out every section of the PR template — do not leave any section blank
4. All automated checks (lint → test → coverage) must pass before merging

---

## Project Conventions

### Code Style

- **Language**: Plain JavaScript (ES modules), Node.js 26+
- **Formatting**: `oxfmt` (2-space indent, line-length 100)
- **Linting**: `oxlint` (strict config in `.oxlint.json`)
- **Testing**: `node --test` with `node:assert`
- **Type safety**: JSDoc annotations only (no TypeScript)

### Style Rules

- Private fields use `#` prefix (e.g., `#state`)
- Functions: `camelCase`, Constants: `UPPER_SNAKE_CASE`
- All public functions and classes MUST have JSDoc with `@param` and `@returns`
- Use `async/await` for all async code — no raw `.then()` chains
- Always attach timeouts to external HTTP/DB calls
- Never leave empty or silent `catch` blocks

### Forbidden Patterns

- Hardcoded secrets or API keys
- `console.log()` in production code (use structured logging)
- `eval()`, `new Function()`
- Wildcard exports (`export * from '...'`)
- Mutating a list while iterating over it
- Blocking I/O inside async functions

### Architecture Notes

- `config.yaml` at the project root + `src/config/loader.js` is the single source of truth for configuration
- All subsystems wire into `index.js` via `src/` modules
- Each public function or class needs test coverage
- Test files mirror source: `src/memory/reader.js` → `tests/unit/memory.test.js`

### Testing Guidelines

- Mock external services — no real API calls or network requests in tests
- Each public function or class must have at least one test
- Run `npm run coverage` to verify 100% coverage before committing
- If `coverage.txt` changes during commit, run `git add -A && git commit --amend -C HEAD`

---

## Security

This project follows [OWASP Top 10](https://owasp.org/www-project-top-10/) guidelines:

- All user input must be validated (prefer `zod` schemas)
- Never store plaintext secrets — use `process.env` or environment variables
- File uploads must pass whitelist + MIME validation
- Outbound tool URLs must be validated against an allowlist
- No `DEBUG=true` in non-local configurations

---

## Need Help?

- Check the [README](README.md) for setup and usage documentation
- Review the [Architecture Overview](docs/OVERVIEW.md) for subsystem details
- Open an issue for questions or feature requests

---

## LangGraph Platform Deployment

madz agents can be deployed to [LangGraph Platform](https://langchain-ai.github.io/langgraph/), or any compatible self-hosted LangGraph server, using the standard `@langchain/langgraph-cli` tooling (`langgraphjs dev`, `langgraphjs up`, `langgraphjs deploy`).

### Prerequisites

- Node.js 20+ (the CLI supports Node 20, 22, and 24).
- A model provider API key exported in your environment (e.g. `OPENAI_API_KEY`). The `langgraph.json` descriptor declares the required environment variable names but never stores secret values — supply them at runtime.
- The `@langchain/langgraph-cli` dev dependency (already declared in `package.json`).

### Configuration

The deployment descriptor lives at the project root as `langgraph.json`:

- `dependencies` — lists the packages the deployment needs (`"."` for the madz package itself).
- `graphs` — maps a graph name to a module path and exported factory. madz exposes `agent` via `./src/agent/langgraphFactory.js:makeGraph`.
- `env` — declares the environment variable names the graph requires. Values are never committed; the CLI reads them from the runtime environment.

The `makeGraph` factory in `src/agent/langgraphFactory.js` builds the madz orchestrator agent via `createDeepAgentsOrchestrator()` and returns the compiled graph. It deliberately passes no checkpointer, because LangGraph Platform injects its own persistence at deploy time.

### Workflow

```bash
# Run the LangGraph API server locally with hot reloading
npx langgraphjs dev

# Build a Docker image and run the server in Docker
npx langgraphjs up

# Generate a Dockerfile for custom deployments
npx langgraphjs dockerfile ./Dockerfile.langgraph
```

Live integration testing against a running LangGraph server requires network access and provider credentials, so it is out of scope for the unit test suite. The unit tests in `tests/unit/agent/langgraphFactory.test.js` validate the descriptor schema, the secret guard (every `env` value is an empty string), and that the declared graph path resolves to a module exporting the factory.
