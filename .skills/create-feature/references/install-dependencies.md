# Install Dependencies

> **Network egress required:** The package-manager install commands in this reference fetch from package registries and require network egress. The `restrictedProcess` tool denies network by default, so these installs must be executed with `network: true` or they will fail with a connection error.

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
  # npm gates package install scripts (postinstall, node-gyp rebuild, etc.)
  # behind an explicit allowlist. Native modules (better-sqlite3, sharp,
  # node-pty, puppeteer, protobufjs) ship install scripts that are NOT run
  # until approved. If `npm install` prints "install-scripts ... not yet
  # covered by allowScripts", the packages install but their scripts are
  # skipped — native bindings may be missing at runtime. Review and approve:
  #   npm install-scripts ls
  #   npm install-scripts approve <pkg>
  # then re-run `npm install` so the approved scripts execute. Only approve
  # scripts for packages this project actually depends on.
elif [ -f "pnpm-lock.yaml" ]; then
  PKG_MANAGER="pnpm"
  TEST_CMD="pnpm test"
  START_CMD="pnpm start"
  pnpm install
  # pnpm 10+ blocks dependency lifecycle scripts (postinstall, install,
  # preinstall) by default — the same class of gate as npm's allowScripts.
  # If `pnpm install` prints "Ignored build scripts: <pkg>", the packages
  # install but their build scripts are skipped — native bindings (esbuild,
  # sharp, prisma) may be missing at runtime. Recovery:
  #   pnpm approve-builds            # interactive allowlist
  # or declare the allowlist in config for CI/agents (non-interactive):
  #   pnpm-workspace.yaml: onlyBuiltDependencies: [<pkg>, ...]   (pnpm 10)
  #   pnpm-workspace.yaml: allowBuilds: ...                      (pnpm 11+)
  # then re-run `pnpm install`. Only approve packages this project actually
  # depends on; do not use dangerouslyAllowAllBuilds.
elif [ -f "yarn.lock" ]; then
  PKG_MANAGER="yarn"
  TEST_CMD="yarn test"
  START_CMD="yarn start"
  yarn install
elif [ -f "bun.lockb" ] || [ -f "bun.lock" ]; then
  PKG_MANAGER="bun"
  # `bun` is not installed in the container. Detect availability; if absent,
  # note it as unavailable rather than invoking a non-existent binary.
  if command -v bun >/dev/null 2>&1; then
    TEST_CMD="bun test"
    START_CMD="bun start"
    bun install
  else
    TEST_CMD=""
    START_CMD=""
    echo "WARNING: bun is not installed in the container. Install bun manually to use this project."
  fi
elif [ -f "pyproject.toml" ] || [ -f "requirements.txt" ] || [ -f "Pipfile" ]; then
  PKG_MANAGER="python3"
  # The container has python3 at /usr/bin/python3; `python` is not present.
  # Detect the test runner: prefer pytest if importable, else fall back to unittest.
  if python3 -c "import pytest" 2>/dev/null; then
    TEST_CMD="python3 -m pytest"
  else
    TEST_CMD="python3 -m unittest"
  fi
  START_CMD="python3 -m <module>"
  # Do NOT swallow install failures with `|| true`. If the install fails,
  # abort the pipeline so a broken dependency state is not committed.
  if ! python3 -m pip install -e . 2>/dev/null; then
    if ! python3 -m pip install -r requirements.txt 2>/dev/null; then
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
  # `bundle` is not in PATH in the container; resolve it via ruby -S bundle.
  # Detect the test runner: prefer rspec if present, else fall back to a Ruby default.
  if command -v rspec >/dev/null 2>&1; then
    TEST_CMD="ruby -S bundle exec rspec"
  else
    TEST_CMD="ruby -S bundle exec rake test"
  fi
  START_CMD="ruby -S bundle exec <command>"
  ruby -S bundle install
elif [ -f "pom.xml" ] || [ -f "build.gradle" ] || [ -f "build.gradle.kts" ]; then
  PKG_MANAGER="gradle"
  # The container installs gradle globally (/usr/bin/gradle); projects may not
  # ship a gradlew wrapper. Use gradle when no wrapper is present.
  if [ -f "gradlew" ]; then
    TEST_CMD="./gradlew test"
    START_CMD="./gradlew run"
  else
    TEST_CMD="gradle test"
    START_CMD="gradle run"
  fi
  echo "Java/Gradle project detected — run the project's build/install command."
else
  echo "WARNING: No recognized package manager detected. Install dependencies manually if required."
fi

echo "PKG_MANAGER=$PKG_MANAGER"
echo "TEST_CMD=$TEST_CMD"
echo "START_CMD=$START_CMD"
```

Verify the install succeeded before proceeding. If the project uses a package manager not listed above, use its equivalent install command and set `PKG_MANAGER`, `TEST_CMD`, and `START_CMD` accordingly. **Never swallow an install failure with `|| true`** — if any install command returns non-zero, abort the pipeline. A broken dependency state must not be committed.

**npm install scripts:** `npm install` may exit 0 while skipping package install scripts (postinstall, node-gyp rebuild) that are not covered by the `allowScripts` allowlist — the warning reads `install-scripts N packages have install scripts not yet covered by allowScripts`. Native modules (better-sqlite3, sharp, node-pty, puppeteer, protobufjs) are commonly affected; without their scripts, native bindings are missing at runtime and tests or the app may fail later with confusing errors. After the install, check for the warning; if present, run `npm install-scripts ls` to review, approve the scripts for packages this project actually depends on (`npm install-scripts approve <pkg>`), and re-run `npm install` so the approved scripts execute. Do not approve scripts blindly — treat the allowlist as a security boundary.

**pnpm build scripts:** pnpm 10+ applies the same gate to dependency lifecycle scripts — `pnpm install` may exit 0 while skipping them, with the warning `Ignored build scripts: <pkg>`. Native modules (esbuild, sharp, prisma) are commonly affected. The interactive `pnpm approve-builds` prompt blocks agents and CI; for non-interactive runs, declare the allowlist in `pnpm-workspace.yaml` instead (`onlyBuiltDependencies` on pnpm 10, `allowBuilds` on pnpm 11+) and re-run `pnpm install`. Never use `dangerouslyAllowAllBuilds` — it disables the protection entirely.

**Other ecosystems:** yarn classic (1.x) and pip run install/build hooks by default with no allowlist gate; cargo's `build.rs` is part of compilation; `go mod download` has no scripts. No action needed for those. (Yarn 4.14+ and bun do gate scripts — `enableScripts` and `trustedDependencies` respectively — but neither is installed in the container.)
