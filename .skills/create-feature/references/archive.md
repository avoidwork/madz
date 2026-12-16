# Archive the OpenSpec Change

**Purpose:** Archive the OpenSpec change and push the archive (and any remaining implementation fixes from Step 9) to the open PR.

1. **Archive the OpenSpec change with automatic sync:**

    1. **Archive with retry on validation failure** (up to 3 attempts):

        ```bash
        ARCHIVE_ATTEMPTS=0
        ARCHIVE_MAX=3
        while [ $ARCHIVE_ATTEMPTS -lt $ARCHIVE_MAX ]; do
          ARCHIVE_ATTEMPTS=$((ARCHIVE_ATTEMPTS + 1))
          echo "Archive attempt $ARCHIVE_ATTEMPTS/$ARCHIVE_MAX..."

          ARCHIVE_OUTPUT=$(cd "$WORKTREE_PATH" && openspec archive "$CHANGE_NAME" --yes 2>&1)
          ARCHIVE_EXIT=$?

          if [ $ARCHIVE_EXIT -eq 0 ]; then
            echo "$ARCHIVE_OUTPUT" > "/tmp/${SESSION_ID}-archive-output.md"
            echo "Archive succeeded on attempt $ARCHIVE_ATTEMPTS."
            break
          fi

          echo "Archive failed (attempt $ARCHIVE_ATTEMPTS): $ARCHIVE_OUTPUT"
          echo "$ARCHIVE_OUTPUT" > "/tmp/${SESSION_ID}-archive-error.md"

          if [ $ARCHIVE_ATTEMPTS -ge $ARCHIVE_MAX ]; then
            echo "ERROR: Archive failed after $ARCHIVE_MAX attempts. Stopping."
            exit 1
          fi
        done
        ```

    2. **When presented with a sync prompt**, automatically choose **sync** (the recommended option). Do not require user input — just select sync:
        - If the prompt shows "Sync now (recommended)" / "Archive without syncing" → choose "Sync now (recommended)"
        - If the prompt shows "Archive now" / "Sync anyway" / "Cancel" → choose "Archive now"
        - If no delta specs exist → proceed without sync prompt

    3. **Resolve spec issues if archive validation failed** (up to 3 fix iterations):

        If the archive step above exited with an error (i.e., `openspec archive` returned non-zero and the loop terminated via `exit 1`), the file `/tmp/${SESSION_ID}-archive-error.md` contains the error details. Use those details to identify and fix the underlying spec issues:

        - Read `/tmp/${SESSION_ID}-archive-error.md` to understand what validation failed (missing requirements, inconsistent specs, task-to-spec mismatches, etc.)
        - Fix the relevant spec documents (proposal.md, design.md, tasks.md, and any spec deltas in `specs/`)
        - Update tasks.md if task-to-spec mapping is broken
        - Re-run the archive attempt (go back to step 1 above)
        - Repeat until archive succeeds or 3 fix iterations are exhausted

        **If archive still fails after 3 fix iterations**, report the remaining validation errors and stop. Do not proceed with an unarchived change.

    4. **Verify** the archive was created:
        ```bash
        ls "$WORKTREE_PATH/openspec/changes/archive/"
        ```

    The change directory should now be under `openspec/changes/archive/YYYY-MM-DD-<name>/`.

2. **Push the archive (and all remaining changes) to the open PR** using the git tool. Do **not** chain `commit-push` — it is not worktree-aware and corrupts the main repo.

    Follow `references/commit-push.md` — Step 10 section. It covers the verify/stage/commit/push sequence through the `git` tool.
