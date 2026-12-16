# Template Population

> **Load this reference when:** you are in Step 4 (Synthesize Description) and need to read, strip, and populate an issue template, or when you are in Step 4.5 (Populate Environment Section) and need to fill in live machine details, or when you are in Step 4.6 (Append Split Recommendation) and need to append a split-recommendation section. The main SKILL.md keeps the workflow concise; this file holds the template-reading/stripping shell helpers and the conditional section logic.

## Step 4 — Synthesize Description

Read the appropriate template from disk, then populate every section with synthesized content derived from the user's description.

**This is purely a grammatical task.** Do not search the codebase, read source files, or look up implementation details. You are rephrasing and structuring what the user has already told you — not investigating the code. The audit (step 6) is where code investigation happens. If you don't know a detail, write `Unknown — user to confirm`.

**Read the template first** — the skill must load the actual file from `.github/ISSUE_TEMPLATE/` so it stays in sync with whatever is on disk:

- **bug** → first try `.github/ISSUE_TEMPLATE/bug_report.md`, fall back to `.github/ISSUE_TEMPLATE.md`
- **feature** → first try `.github/ISSUE_TEMPLATE/feature_request.md`, fall back to `.github/ISSUE_TEMPLATE.md`
- **chore**, **docs**, **test** → first try `.github/ISSUE_TEMPLATE/feature_request.md`, fall back to `.github/ISSUE_TEMPLATE.md`

**Verify template exists before reading**; fall back gracefully:

```bash
# Determine which template to use
if [ "$CATEGORY" = "bug" ]; then
  TEMPLATE_PATH=".github/ISSUE_TEMPLATE/bug_report.md"
else
  TEMPLATE_PATH=".github/ISSUE_TEMPLATE/feature_request.md"
fi

# Try the specific template first, then fall back to the general one
if [ ! -f "$TEMPLATE_PATH" ]; then
  TEMPLATE_PATH=".github/ISSUE_TEMPLATE.md"
fi

# If nothing exists, report error and stop
if [ ! -f "$TEMPLATE_PATH" ]; then
  echo "ERROR: No issue template found. Expected one of:"
  echo "  .github/ISSUE_TEMPLATE/bug_report.md"
  echo "  .github/ISSUE_TEMPLATE/feature_request.md"
  echo "  .github/ISSUE_TEMPLATE.md"
  exit 1
fi
```

The template may contain YAML frontmatter — strip it before populating. Use `sed` to remove lines between the first `---` and second `---` portably (with `-e` for multi-command):

```bash
# Strip YAML frontmatter (lines between first and second ---)
# Two-pass approach for POSIX sed compatibility:
#   Pass 1: delete from line 1 through first --- (inclusive)
#   Pass 2: delete from the next --- through end of file
sed '1,/^---$/d' "$TEMPLATE_PATH" | sed '1,/^---$/d'
```

**Rules for synthesis:**
- Fill **every** section. Never leave a section blank.
- If you cannot infer a detail (e.g., OS, Node version), write `Unknown — user to confirm` rather than guessing.
- The **Summary** should be 1-2 sentences, clear and direct.
- The **Motivation** (for feats) should explain the "why" — the problem being solved.
- The **Proposed Solution** (for feats) should be actionable — what the implementation would look like.
- For fixes, the **Reproduction** steps should be concrete and sequential.
- For fixes, the **Expected** vs **Actual** behavior should be clearly contrasted.

**For feat issues, append these sections after the Proposed Solution (before Alternatives Considered):**

- **Dependencies** — Name the npm packages (or system dependencies) the implementation will use, with version ranges and a brief justification. If the user didn't specify, research the most common/active package for the capability. Format:
  ```markdown
  ## Dependencies

  - **<Package name>** (v<x.y.z>+ — <brief justification, e.g., "actively maintained, 2M+ weekly downloads">)
  - **System dependency** — <if applicable, e.g., "Python 3.10+ with pip">
  ```

- **Testing Strategy** — One paragraph describing how the feature will be tested. Include unit tests, integration tests, and edge cases. Format:
  ```markdown
  ## Testing Strategy

  - **Unit tests**: <what to test, e.g., "Verify Zod schema validation for all inputs">
  - **Integration test**: <how to test end-to-end, e.g., "Generate output and verify structure">
  - **Edge cases**: <list 2-3 edge cases, e.g., "Empty input, very long text, unsupported formats">
  ```

- **Security Considerations** — One paragraph referencing AGENTS.md 1.2 requirements. Include credential management, input validation, and any OWASP-relevant concerns. Format:
  ```markdown
  ## Security Considerations

  - **Credential storage**: <e.g., "All API keys stored in process.env only — never in config files">
  - **Input validation**: <e.g., "Validate all user input against Zod schemas before processing">
  - **OWASP**: <e.g., "Parameterized queries for all database operations, URL allowlist for outbound requests">
  ```

**For fix issues, append these sections after the Expected/Actual contrast:**

- **Root Cause Analysis** — One paragraph describing the likely root cause based on the user's description. If you cannot determine the root cause from the description alone, write `Unknown — audit required`.
- **Testing Strategy** — One paragraph describing regression tests to prevent recurrence.
- **Security Considerations** — If the fix touches sensitive areas (auth, input handling, file I/O), note OWASP-relevant concerns.

**Capture the populated template body** — store it in `$FULL_TEMPLATE_BODY` for use in Step 5:

```bash
# Read the template, strip frontmatter, and store in variable
# Two-pass approach for POSIX sed compatibility:
#   Pass 1: delete from line 1 through first --- (inclusive)
#   Pass 2: delete from the next --- through end of file
FULL_TEMPLATE_BODY=$(sed '1,/^---$/d' "$TEMPLATE_PATH" | sed '1,/^---$/d')
```

## Step 4.5 — Populate Environment Section

**If the template contains an "Environment" section, populate it with live machine details before creating the issue.** Do this after step 4 (Synthesize Description) and before step 5 (Create the Issue).

1. **Check for an Environment section** — Scan the populated template body for a section titled `## Environment` (or similar, case-insensitive). If none exists, skip this step.

2. **Gather machine details:**
   - **OS:** Run `uname -s` and `uname -r` to get the OS name and kernel version. Format: `OS_NAME KERNEL_VERSION` (e.g., `Linux 7.0.2-7-pve`).
   - **Node.js:** Run `node --version` to get the Node version (e.g., `v25.8.1`).
   - **madz version:** Read `package.json` from the project root and extract the `version` field. Use `node -e "console.log(require('./package.json').version)"`.
   - **LLM provider:** If the user's description mentions a specific provider (e.g., OpenAI, Anthropic), use that. Otherwise write `Unknown — user to confirm`.

3. **Replace placeholder values** — In the template body, replace the Environment section's placeholder lines with the actual values. Typical placeholders look like:
   ```
   - **OS**: (e.g., macOS 14.5, Ubuntu 24.04, Windows 11)
   - **Node.js**: (e.g., 24.2.0)
   - **madz version**: (e.g., 1.7.3 — check `npm list @avoidwork/madz` or Docker tag)
   - **LLM provider**: (e.g., OpenAI gpt-4o, Anthropic claude-3.5-sonnet)
   ```
   Replace each line's placeholder with the actual value. Preserve the `**KEY**:` format.

4. **Handle `#` characters carefully** — GitHub interprets `#` as a link trigger in certain contexts. When writing values, **always omit `#` in inline content**:

    - ❌ `issue #290` in prose → ✅ `issue 290` in prose
    - ❌ `line #42` → ✅ `line 42`
    - ❌ `v25#8` → ✅ `v25.8`

    **Exception:** Issue references in the form `#<number>` (e.g., `resolves #42`, `see #17`) are **preserved** and SHOULD NOT be stripped — GitHub uses them to create clickable links to those issues. This rule applies only to stray `#` characters in content, not to valid GitHub issue references.

5. **Write the updated body** to the temp file before proceeding to step 5.

## Step 4.6 — Append Split Recommendation (if scope judgment triggered)

**If step 2.5 flagged bundling, append a "Split Recommendation" section to the issue body.** This goes after the Environment section (step 4.5) and before the OpenSpec Note.

```markdown
## Split Recommendation

This issue bundles multiple distinct capabilities. Consider splitting into separate issues:

- **<Capability 1>** — <brief reason why it should be separate>
- **<Capability 2>** — <brief reason why it should be separate>
- **<Capability 3>** — <brief reason why it should be separate>

**MVP recommendation:** Start with <first capability> as it has the least dependencies and highest immediate value.
```

**Write the updated body** to the temp file before proceeding to step 5.

**Example transformation:**
```
Before:
## Environment
- **OS**: (e.g., macOS 14.5, Ubuntu 24.04, Windows 11)
- **Node.js**: (e.g., 24.2.0)
- **madz version**: (e.g., 1.7.3)
- **LLM provider**: (e.g., OpenAI gpt-4o)

After:
## Environment
- **OS**: Linux 7.0.2-7-pve
- **Node.js**: v25.8.1
- **madz version**: 1.7.5
- **LLM provider**: OpenAI gpt-4o
```
