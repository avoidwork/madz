# Install Dependencies

After the worktree is created, install the project dependencies before any tests run. Detect the project's language and package manager from the files present in the worktree, then run the appropriate install command. Do not assume npm — support any project and language loaded into madz.

```bash
cd "$WORKTREE_PATH"

# Detect the package manager / language from lockfiles and manifest files.
# Set PKG_MANAGER, TEST_CMD, and START_CMD so Steps 7 and 8 use the right
# commands for the detected ecosystem instead of hardcoding npm/node.
PKG_MANAGER=""
TEST_CMD=""
START_CMD=""

if [ -f "package-lock.json" ] || [ -f "package.json" ]; then
  PKG_MANAGER="npm"
  TEST_CMD="npm test"
  START_CMD="npm start"
  npm install
elif [ -f "pnpm-lock.yaml" ]; then
  PKG_MANAGER="pnpm"
  TEST_CMD="pnpm test"
  START_CMD="pnpm start"
  pnpm install
elif [ -f "yarn.lock" ]; then
  PKG_MANAGER="yarn"
  TEST_CMD="yarn test"
  START_CMD="yarn start"
  yarn install
elif [ -f "bun.lockb" ] || [ -f "bun.lock" ]; then
  PKG_MANAGER="bun"
  TEST_CMD="bun test"
  START_CMD="bun start"
  bun install
elif [ -f "pyproject.toml" ] || [ -f "requirements.txt" ] || [ -f "Pipfile" ]; then
  PKG_MANAGER="python"
  TEST_CMD="python -m pytest"
  START_CMD="python -m <module>"
  # Do NOT swallow install failures with `|| true`. If the install fails,
  # abort the pipeline so a broken dependency state is not committed.
  if ! python -m pip install -e . 2>/dev/null; then
    if ! pip install -r requirements.txt 2>/dev/null; then
      echo "ERROR: Python dependency install failed."
      exit 1
    fi
  fi
elif [ -f "Cargo.toml" ]; then
  PKG_MANAGER="cargo"
  TEST_CMD="cargo test"
  START_CMD="cargo run"
  cargo build
elif [ -f "go.mod" ]; then
  PKG_MANAGER="go"
  TEST_CMD="go test ./..."
  START_CMD="go run ."
  go mod download
elif [ -f "Gemfile" ]; then
  PKG_MANAGER="bundle"
  TEST_CMD="bundle exec rspec"
  START_CMD="bundle exec <command>"
  bundle install
elif [ -f "pom.xml" ] || [ -f "build.gradle" ] || [ -f "build.gradle.kts" ]; then
  PKG_MANAGER="gradle"
  TEST_CMD="./gradlew test"
  START_CMD="./gradlew run"
  echo "Java/Gradle project detected — run the project's build/install command."
else
  echo "WARNING: No recognized package manager detected. Install dependencies manually if required."
fi

echo "PKG_MANAGER=$PKG_MANAGER"
echo "TEST_CMD=$TEST_CMD"
echo "START_CMD=$START_CMD"
```

Verify the install succeeded before proceeding. If the project uses a package manager not listed above, use its equivalent install command and set `PKG_MANAGER`, `TEST_CMD`, and `START_CMD` accordingly. **Never swallow an install failure with `|| true`** — if any install command returns non-zero, abort the pipeline. A broken dependency state must not be committed.
