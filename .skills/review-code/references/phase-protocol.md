# Phase Protocol

## Phase 0: Discovery

0. **Parse the target argument.** Read the text after `/review-code` (the *target argument*) and classify it into exactly one of four modes. Validation runs before derivation.

   ```bash
   # The target argument is the text after /review-code.
   TARGET="$1"   # e.g. "pr 42", "pending", "src/tools/web", or ""

   # Reject unsafe URL schemes up front.
   case "$TARGET" in
     file://*|gopher://*|dict://*)
       echo "ERROR: Unsafe URL scheme in target argument. Rejected."
       exit 1 ;;
   esac

   # Classify the mode (first token wins).
   FIRST_TOKEN=$(echo "$TARGET" | awk '{print $1}')
   SECOND_TOKEN=$(echo "$TARGET" | awk '{print $2}')

   case "$FIRST_TOKEN" in
     pr)
       # PR mode: the next token must be a numeric PR number.
       if ! echo "$SECOND_TOKEN" | grep -qE '^[0-9]+$'; then
         echo "ERROR: Invalid PR number '$SECOND_TOKEN'. Expected a numeric PR number."
         exit 1
       fi
       MODE="pr"
       PR_NUMBER="$SECOND_TOKEN"
       ;;
     pending|--staged|--unstaged)
       MODE="pending"
       PENDING_SCOPE="$FIRST_TOKEN"   # pending | --staged | --unstaged
       ;;
     "")
       MODE="default"
       ;;
     *)
       # Path mode: the target must resolve to an existing path within the repo root.
       # REPO_ROOT is captured from the git tool's rev-parse --show-toplevel result.
       if [ ! -e "$TARGET" ]; then
         echo "WARNING: Target path '$TARGET' does not exist. Nothing to audit."
         exit 0
       fi
       RESOLVED=$(realpath "$TARGET" 2>/dev/null || echo "$TARGET")
       case "$RESOLVED" in
         "$REPO_ROOT"/*) MODE="path"; TARGET_PATH="$RESOLVED" ;;
         *)
           echo "ERROR: Target path '$TARGET' resolves outside the repository root. Rejected."
           exit 1 ;;
       esac
       ;;
   esac
   echo "MODE=$MODE"
   ```

   **Mode grammar (precedence, first token wins):**
   - `pr <number>` → **PR mode** (number must match `^[0-9]+$`).
   - `pending`, `--staged`, `--unstaged` → **pending-changes mode**.
   - Any other token that resolves to an existing path within the repo root → **path mode** (a single file or directory).
   - Empty → **default mode** (existing directory-tree discovery).

   **Validation (runs before derivation):** a PR number must match `^[0-9]+$`; a path must exist and resolve within the repository root; inputs beginning with `file://`, `gopher://`, or `dict://` are rejected.

   **File-set derivation per mode** — the derived file set becomes the phase queue; the audit engine (classification → catalog → rules → score → grade → issue) is identical across all modes.

   - **PR mode:** derive the changed-file list via `gh pr view "$PR_NUMBER" --json files` and use `gh pr diff "$PR_NUMBER"` for context. Build the phase queue from that file set. **One issue per PR.** If the PR has no changed source files, report "nothing to audit" and produce no issue.
   - **Pending-changes mode:** derive changed files via the `git` tool's `diff` action — `action: "diff"`, `cached: true`, `nameOnly: true` for staged, and `action: "diff"`, `nameOnly: true` for unstaged (scope set by `PENDING_SCOPE`: `--staged` → staged only, `--unstaged` → unstaged only, `pending` → both). Build the phase queue from that file set. **One issue for the pending changes.** If the working tree is clean, report "nothing to audit" and produce no issue.
   - **Path mode:** accept a single directory OR a single file as the target; build the phase queue from just that path. **One issue for the path.** If the path does not exist, skip with a warning and produce no issue.
   - **Default mode:** unchanged — the existing `find . -maxdepth 2` directory-tree discovery below (steps 3–6) applies.

   For PR, pending-changes, and path modes, the derived file set replaces the directory enumeration in steps 3–6; the phase queue holds one entry per derived target (one issue per target). For default mode, steps 3–6 run unchanged.

1. **Derive repository info** once at the start (used for all issue operations). Invoke the `git` tool with `action: "remote"`, `sub: "get-url"`, `remote: "origin"`; the result's `url` field is `GIT_REMOTE`. If `ok` is false, no remote 'origin' was found — report the error and stop.
   ```bash
   # GIT_REMOTE is captured from the git tool's remote get-url result (the `url` field).
   if echo "$GIT_REMOTE" | grep -q '^git@'; then
     REPO=$(echo "$GIT_REMOTE" | sed 's/.*@[^:]*:\(.*\)\.git$/\1/')
   elif echo "$GIT_REMOTE" | grep -q 'github\.com'; then
     REPO=$(echo "$GIT_REMOTE" | sed 's/.*github\.com[/:]\(.*\)\.git$/\1/')
   else
     echo "ERROR: Could not parse repository from remote '$GIT_REMOTE'."
     exit 1
   fi
   echo "REPO=$REPO"
   ```

2. **Clean state.** Delete any existing state file: `rm -f "$STATE_FILE"`

3. **Enumerate source directories.** Discover the source code directories within the cwd. A directory is a source directory if it (or any descendant) contains at least one supported source file. Scan the cwd and its immediate subdirectories, excluding common non-source patterns:
   ```bash
   # Discover source directories within the cwd (top-level and immediate subdirs)
   # that contain supported source files, excluding common non-source patterns.
   find . -maxdepth 2 -type d \
     ! -path './.git*' \
     ! -path './node_modules*' \
     ! -path './.next*' \
     ! -path './dist*' \
     ! -path './build*' \
     ! -path './target*' \
     ! -path './vendor*' \
     ! -path './__pycache__*' \
     ! -path './.skills*' \
     ! -path './docs*' \
     ! -path './tests*' \
     ! -path './test*' \
     ! -path './tmp*' \
     ! -path './memory*' \
    ! -path './.github*' \
    ! -path './.venv*' \
    ! -path './.venv-filter*' \
    ! -path './.husky*' \
    -type d | sort | while read dir; do
      if find "$dir" -maxdepth 1 -type f \
        \( -name '*.js' -o -name '*.jsx' -o -name '*.ts' -o -name '*.tsx' -o -name '*.mjs' -o -name '*.cjs' \
           -o -name '*.py' -o -name '*.pyi' \
           -o -name '*.rb' \
           -o -name '*.go' \
           -o -name '*.java' \
           -o -name '*.rs' \
           -o -name '*.tf' -o -name '*.hcl' \
           -o -name '*.sh' -o -name '*.bash' \) | grep -q .; then
         echo "$dir"
       fi
     done
   ```

4. Sort them alphabetically (the `find | sort` above handles this).

5. Build the phase queue: `[<dir1>, <dir2>, ...]` in alphabetical order. If no source directories are discovered, report that there is nothing to audit and stop.

6. **Save the phase queue** to the state file:
   ```bash
   cat > "$STATE_FILE" << EOF
   # Audit State

   ## Phase Queue
   EOF
   # Append discovered source directories
   find . -maxdepth 2 -type d \
     ! -path './.git*' \
     ! -path './node_modules*' \
     ! -path './.next*' \
     ! -path './dist*' \
     ! -path './build*' \
     ! -path './target*' \
     ! -path './vendor*' \
     ! -path './__pycache__*' \
     ! -path './.skills*' \
     ! -path './docs*' \
     ! -path './tests*' \
     ! -path './test*' \
     ! -path './tmp*' \
     ! -path './memory*' \
    ! -path './.github*' \
    ! -path './.venv*' \
    ! -path './.venv-filter*' \
    ! -path './.husky*' \
    -type d | sort | while read dir; do
      if find "$dir" -maxdepth 1 -type f \
        \( -name '*.js' -o -name '*.jsx' -o -name '*.ts' -o -name '*.tsx' -o -name '*.mjs' -o -name '*.cjs' \
           -o -name '*.py' -o -name '*.pyi' \
           -o -name '*.rb' \
           -o -name '*.go' \
           -o -name '*.java' \
           -o -name '*.rs' \
           -o -name '*.tf' -o -name '*.hcl' \
           -o -name '*.sh' -o -name '*.bash' \) | grep -q .; then
         echo "- [ ] $dir" >> "$STATE_FILE"
       fi
     done
   echo "" >> "$STATE_FILE"
   echo "## Current Phase" >> "$STATE_FILE"
   # Set the first discovered directory as the current phase
   FIRST_DIR=$(grep '^- \[ \]' "$STATE_FILE" | head -1 | sed 's/^- \[ \] //')
   echo "$FIRST_DIR" >> "$STATE_FILE"
   echo "" >> "$STATE_FILE"
   echo "## Completed" >> "$STATE_FILE"
   echo "" >> "$STATE_FILE"
   echo "## Findings" >> "$STATE_FILE"
   ```

7. **Proceed** to directory processing immediately.

## Directory Processing

Each directory is independent and gets its own issue, so there is no ordering dependency.

### Directory Scan Execution

For each directory in the queue:

1. **Read state.** Read the state file to get the current phase:
   ```bash
   CURRENT_PHASE=$(grep -A1 "^## Current Phase" "$STATE_FILE" | tail -1 | tr -d ' \n')
   echo "Processing: $CURRENT_PHASE"
   ```

2. **Enumerate files.** List all files in the target directory across all supported languages:
   ```bash
   # Recurse into subdirectories, excluding common patterns and build artifacts
   find "$CURRENT_PHASE" -type f \
     ! -path '*/node_modules/*' \
     ! -path '*/.git/*' \
     ! -path '*/__tests__/*' \
     ! -path '*/test/*' \
     ! -path '*/tests/*' \
     ! -path '*/.next/*' \
     ! -path '*/dist/*' \
     ! -path '*/build/*' \
     ! -path '*/target/*' \
     ! -path '*/vendor/*' \
     ! -path '*/__pycache__/*' \
     ! -name '*.test.*' \
     ! -name '*.spec.*' \
     ! -name '*.d.ts' \
     ! -name '*.js.map' \
     ! -name '*.min.*' \
     \( -name '*.js' -o -name '*.jsx' -o -name '*.ts' -o -name '*.tsx' -o -name '*.mjs' -o -name '*.cjs' \
        -o -name '*.py' -o -name '*.pyi' \
        -o -name '*.rb' \
        -o -name '*.go' \
        -o -name '*.java' \
        -o -name '*.rs' \
        -o -name '*.tf' -o -name '*.hcl' \
        -o -name '*.sh' -o -name '*.bash' \)
   ```

3. **Classify each file by language.** Map each file's extension to a language per the Language Support table. Load that language's rule catalog from `references/`.

4. **Audit each file.** For each file, run every rule in its language's catalog plus the universal rules. Record `(rule_id, file, count)` for each rule that matches. Apply structural rules by direct inspection.

5. **Compute the score.** Sum the finding counts by severity, then apply the fixed weights per the **Scoring** section above (the formula is defined there — do not redefine it).

6. **Assign the grade.** Use the decision tool rubric if available; otherwise use the deterministic grade mapping.

7. **Report Output.** Display the audit results using the standard Output Format below. Do **not** file an issue yet.

8. **Prompt to file issues.** Use the `clarify` tool to ask whether to file a GitHub issue for this directory's findings. Do **not** invoke `create-issue` automatically — the user decides.

   ```
   Question: "File a GitHub issue for the audit findings in $CURRENT_PHASE?"
   Type: choice
   Options: yes, no
   ```

   - If the answer is **no**, skip issue creation and body update. Proceed to Step 10 (Update State).
   - If the answer is **yes**, proceed to Step 9.

9. **Create Issue** (only if the user chose yes). Invoke the `create-issue` skill with a synthesized description:
   ```
   create-issue Audit findings for $CURRENT_PHASE: Grade <GRADE> (score <SCORE>). Found N critical, N high, N medium, N low issues. See audit results below for details.
   ```

   **Capture `ISSUE_NUMBER` from the create-issue output** (the chained skill prints `ISSUE_NUMBER=<number>`):

   ```bash
   # ISSUE_NUMBER is read from the conversation context, not a shell variable.
   # The chained skill prints a line like: ISSUE_NUMBER=42
   # Substitute the actual number read from the conversation here.
   ISSUE_NUMBER="<ISSUE_NUMBER_VALUE>"
   if [ -z "$ISSUE_NUMBER" ]; then
     echo "ERROR: Could not capture ISSUE_NUMBER from create-issue output."
     exit 1
   fi
   echo "ISSUE_NUMBER=$ISSUE_NUMBER"
   ```

   **After creating the issue (or failing to), continue to Step 10.** Do not stop or wait for further input — the pipeline proceeds automatically.

10. **Update Issue Body** (only if an issue was created). Append a structured audit table to the issue. Collect findings into a temp file, then write them to the issue:

   ```bash
   AUDIT_FILE=$(mktemp)

   # Write the audit table header
   printf "| Rule | File | Severity | Summary |\n|------|------|----------|---------|\n" > "$AUDIT_FILE"

   # Append each finding as a table row (populated from the audit results collected above)
   # Example: printf "| SEC-001 | src/foo.py | critical | Hardcoded secret pattern (N occurrences) |\n" >> "$AUDIT_FILE"

   # IMPORTANT: append the audit table to the EXISTING issue body. Do NOT use
   # `gh issue edit --body-file "$AUDIT_FILE"` alone — that replaces the entire
   # body and destroys the description create-issue wrote. Read the current
   # body, combine it with the audit table, and write the combined body back.
   CURRENT_BODY=$(gh issue view "$ISSUE_NUMBER" --json body --jq '.body' --repo "$REPO" 2>/dev/null || true)
   {
     printf '%s\n' "$CURRENT_BODY"
     printf '\n## Audit Findings\n\n'
     cat "$AUDIT_FILE"
   } > "$AUDIT_FILE.combined"

   gh issue edit "$ISSUE_NUMBER" --body-file "$AUDIT_FILE.combined" --repo "$REPO"

   # Verify the body was updated successfully and the original description preserved
   VERIFY_BODY=$(gh issue view "$ISSUE_NUMBER" --json body --jq '.body' --repo "$REPO" 2>/dev/null || true)
   if ! echo "$VERIFY_BODY" | grep -q "Rule.*File.*Severity.*Summary"; then
     echo "WARNING: Failed to verify audit table was written to issue #$ISSUE_NUMBER."
   else
     echo "Audit table verified on issue #$ISSUE_NUMBER."
   fi

   rm -f "$AUDIT_FILE" "$AUDIT_FILE.combined"
   ```

11. **Update State.** Mark the directory as completed in the state file:
    ```bash
    # Use | as sed delimiter to safely handle directory paths containing /
    ESCAPED_PHASE=$(echo "$CURRENT_PHASE" | sed 's/[|&]/\\&/g')
    sed -i "s|- \[ \] $ESCAPED_PHASE|- [x] $ESCAPED_PHASE|" "$STATE_FILE"
    # Append findings
    echo "" >> "$STATE_FILE"
    echo "## Findings: $CURRENT_PHASE" >> "$STATE_FILE"
    echo "[Findings stored here]" >> "$STATE_FILE"
    ```

12. **Advance.** Move to the next directory in the queue. If none remain, delete the state file (`rm -f "$STATE_FILE"`) and report completion.
