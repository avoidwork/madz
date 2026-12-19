# Software Factory

`madz` is a self-contained software factory. The entire delivery pipeline — issue, spec, implementation, test, review, pull request, merge, semantic versioning, and release — runs inside one container, driven by the bundled skills in `.skills/`. This guide walks a new user through what a factory definition is, how to run one from GitHub issues, how to mount your projects, and how to schedule the pipeline to run on its own.

> **Reference:** [SKILLS.md](./SKILLS.md) for the full bundled-skill catalog, [DOCKER.md](./DOCKER.md) for the container reference, [GETTING_STARTED.md](./GETTING_STARTED.md) for project context.

---

## What a Factory Definition Is

A factory definition is the pipeline that turns a GitHub issue into shipped software. It is not a single script — it is a chain of bundled skills, each responsible for one stage:

| Stage | Skill | What it does |
| ----- | ----- | ------------ |
| **Issue** | `create-issue` | Synthesizes a title and description from your request, categorizes it (`fix`/`feat`), creates the GitHub issue, and audits the codebase for actionable context. |
| **Scan** | `scan-issues` | Finds open issues labeled `approved` (excluding `in progress`), processes the oldest ones through `fix-issue`, and drives the whole pipeline. |
| **Implement** | `create-feature` | Proposes the change via OpenSpec, applies the tasks in an isolated git worktree, tests, opens the PR, audits, and archives. |
| **Review** | `review-code` | Audits the code for bugs, security issues, and performance problems. |
| **Merge** | `commit-push` | Stages, commits, pushes, and opens the PR; auto-merge is gated on the audit passing. |
| **Semantic Versioning** | `update-semver` | Audits the delta since the last tag, decides major/minor/patch, bumps the version, and regenerates the changelog. |
| **Release** | `git-tag` | Creates an annotated tag and pushes it to origin. |

The factory is **self-contained** because every stage runs on the toolchain that ships in the container — Node.js, Python, Ruby, Go, Java, Rust, Terraform, Chromium, git, and the GitHub CLI. No external CI service or build farm is required.

---

## Run a Factory from GitHub Issues

The entry point is a GitHub issue. You describe the work, `create-issue` turns it into a proper issue, and `scan-issues` drives it through the pipeline.

Everything in this workflow is driven through the prompt interface — you describe what you want and madz does the rest. There is no CLI to operate.

### 1. One-time setup: add the labels

The pipeline relies on a set of GitHub labels: `approved`, `in progress`, `bug`, `feature`, `chore`, `docs`, and `test`. Set them up once per repository by prompting madz:

```
Add the labels needed for the skills we have
```

madz creates the labels the bundled skills expect. This is a one-time setup per repo.

### 2. Set project context

Before running a skill that targets a specific repository, pin the working directory with `/projects` so the agent resolves the right project:

```
/projects
```

This opens the projects panel, listing every directory under `projects/`. Select the project you're working on and it becomes the **active project** — the agent's file operations and the `@` file picker now target that project's directory instead of the container root. The status bar shows the active project's name.

This matters for `/create-issue`, `/scan-issues`, and `/review-code`: they operate on the repository in the active project, so setting context first ensures they run against the right one.

### 3. Create the issue

Describe the work in plain language. The `create-issue` skill synthesizes a title and description, categorizes it, creates the issue on GitHub, and appends audit findings and fix steps:

```
/create-issue add a file upload endpoint with whitelist validation
```

The skill determines the target repository from the git remote — never hardcode a repo name. It requires the `gh` CLI to be authenticated and must be run from the project root.

### 4. Approve the issues

`scan-issues` only processes issues labeled `approved` that are **not** labeled `in progress`. The `approved` label is **not** applied automatically — you must specify it. Rather than labeling each issue by hand, prompt madz to add the label:

```
Add the approved label to the issues
```

madz applies the `approved` label to the issues you're ready to have worked. You can also target a single issue by name or number:

```
Add the approved label to issue 42
```

If you want the issues a skill creates to be picked up automatically, tell madz to add the `approved` label when it creates them.

### 5. Run the scan

`scan-issues` finds the oldest approved, unassigned issues, processes them sequentially through `fix-issue` → `create-feature`, and reports the outcome:

```
/scan-issues
```

Each run processes the oldest `MAX_ISSUES` approved issues (default 5), sequentially — oldest first, one at a time. It sets squash auto-merge only when the audit passes, checks out `main` and pulls after each merge, and recovers incomplete subagent runs in-line rather than re-dispatching them.

Because it defaults to the 5 oldest issues and processes them sequentially, a high-frequency schedule won't overrun the queue. If a run is still working through the oldest issues when the next scheduled run fires, the remaining queued issues are simply picked up by the next run — nothing is lost, and the work is never duplicated. The `MAX_ISSUES` cap keeps a single run from exhausting resources, and the sequential processing keeps the pipeline from racing itself.

---

## Feed the Factory with Scheduled Code Reviews

The factory isn't only driven by issues you write by hand. `review-code` audits a directory tree for bugs, security vulnerabilities, and performance issues, and files a consolidated issue per target via `create-issue`. Schedule it on your projects — or specific directories inside them — and the issues it creates become the input to a scheduled `scan-issues`.

### Schedule a review of a project

Prompt madz to run `review-code` on a project on a schedule:

```
Set a daily job to run review-code in the X project
```

### Schedule a review of a specific directory

`review-code` accepts a named path — a single file or directory. Prompt madz to target a specific directory inside a project:

```
Set a daily job to run review-code on src/ in the X project
```

```
Set a weekly job to run review-code on the auth module in project x
```

### Wire the issues into the pipeline

`review-code` files issues via `create-issue`, but those issues are **not** auto-approved. To have them picked up by your scheduled `scan-issues`, prompt madz to add the `approved` label to the issues it creates:

```
When review-code creates issues, add the approved label
```

Then the loop closes: `review-code` finds problems and files them, the `approved` label marks them for work, and the scheduled `scan-issues` picks them up and drives them through the pipeline.

> **Note:** `review-code` requires the `gh` CLI for issue creation and the `decision` tool for grade assignment. It audits the languages installed in the project's Dockerfile.

---

## Mount Your Projects

The factory works on your repositories. Mount them into the container at `/app/projects/` so the agent can see and work on them.

### Volume strategy

The recommended layout uses **named volumes** for state that must survive container recreation (checkpoints, vector search) and a **bind mount** for your projects. The `|| echo 'volume exists'` guard makes the script idempotent — it won't fail if a volume already exists:

```bash
docker volume create madz-checkpoints || echo 'volume exists'
docker volume create madz-vectorsearch || echo 'volume exists'

docker run -d \
  --name madz \
  --restart unless-stopped \
  -p 2222:22 \
  -v ./memory:/app/memory \
  -v madz-checkpoints:/app/memory/checkpoints \
  -v madz-vectorsearch:/app/memory/vectorSearch \
  -v ~/Projects:/app/projects \
  -v ./skills:/app/skills \
  -v ./tmp:/app/tmp \
  -v ./logs:/home/madz/.cache/madz/logs \
  -e OPENAI_API_KEY="your-key" \
  avoidwork/madz:latest
```

- **`madz-checkpoints`** — named volume for the SQLite checkpoint database (`/app/memory/checkpoints`). Docker-managed, survives container recreation.
- **`madz-vectorsearch`** — named volume for the semantic search index (`/app/memory/vectorSearch`).
- **`~/Projects`** — bind mount for your repositories, visible inside the container at `/app/projects/<repo>`.

Your repositories are now visible at `/app/projects/<repo>`. The system prompt carries a standing directive that each immediate subdirectory of `projects/` is a standalone project root — so naming a project is enough for the agent to resolve it and work there.

> **Reference:** [GETTING_STARTED.md](./GETTING_STARTED.md) §Set Project Context, [DOCKER.md](./DOCKER.md) §Volume strategy.

---

## Schedule the Factory with a Cron Job

You don't set cron jobs directly — you **prompt** madz to set one up. The agent translates your request into a `cronJob` create, installing it into the system crontab and persisting it to `memory/schedules/`.

### Set an hourly scan on a specific project

To run `scan-issues` on a specific project every hour, prompt madz in plain language:

```
Set an hourly job to run scan-issues in the X project
```

or, for a different project:

```
Set an hourly job to run scan-issues in project x
```

The agent resolves the project name to its directory under `/app/projects/`, creates a cron job with the `scan-issues` skill, and scopes it to that project via the job's `input`. The job is persisted to `memory/schedules/<name>.json` and installed into the system crontab, so it survives container restarts.

### Tune the frequency

The `scan-issues` skill is designed to run hourly, but the cadence is yours. For a faster turnaround on a busy project, prompt for a shorter interval:

```
Set a job to run scan-issues in the X project every 10 minutes
```

```
Set a job to run scan-issues in project x every 5 minutes
```

The agent converts the interval into the appropriate cron expression.

### Verify and manage the job

List the scheduled jobs to confirm the factory is running:

```
/cron list
```

You can pause, resume, or remove a job by prompting madz — e.g. "pause the hourly scan-issues job for project x." The `cronJob` tool supports `create`, `list`, `update`, `pause`, `resume`, `run`, and `remove`.

> **Note:** The `cronJob` tool is registered only when the `network:outbound` permission is granted. The `scan-issues` skill requires the `gh` CLI authenticated with the target repository.

---

## The Factory in Practice

A complete self-running factory looks like this:

1. **Set project context** — use `/projects` to pin the active project before running a skill.
2. **One-time setup** — prompt madz to add the labels the skills need.
3. **Create issues** — describe work with `/create-issue`, or schedule `review-code` to find problems and file them.
4. **Approve them** — prompt madz to add the `approved` label to the issues you're ready to have worked (it is not automatic).
5. **Schedule the scan** — prompt madz to run `scan-issues` on your project hourly (or every 5–10 minutes).
6. **Let it run** — `scan-issues` drives approved issues through `fix-issue` → `create-feature` → `commit-push` → `update-semver` → `git-tag`, opening and auto-merging PRs on audit pass.

Your projects are mounted when you create the container (see [Mount Your Projects](#mount-your-projects)) — that's a one-time deployment step, not part of the day-to-day workflow.

You set up the machinery once — the labels, the scheduled reviews, and the scheduled scans. After that, the factory runs end to end inside the container, on your data, without leaving your environment.
