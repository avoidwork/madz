# Proposal

## Why

The madz sovereign software factory installs toolchains for Python, Ruby, Go, Java, Rust, Node.js, Terraform, and C/C++, but Lua is absent from the review layer. Lua is used in production — embedded scripting, game development, and configuration (Neovim, OpenResty) — so a factory that cannot audit Lua has a coverage gap that matters for deployments pointed at codebases they own.

## What Changes

- Add `lua5.4`, `luajit`, and `luarocks` to the Dockerfile runtime stage apt-get install line; install `luacheck` via `luarocks install luacheck` (it is a LuaRocks module, not a Debian package).
- Add a build-time assertion (`RUN lua5.4 -v && luacheck --version`) after the existing Ruby assertion, so a broken Lua toolchain is caught at build time.
- Add `.skills/review-code/references/lua.md`, a Lua rule catalog covering global variable leaks, nil handling, coroutine misuse, string concatenation in hot paths, and shadowed variables.
- Add a Lua row to the Language Support table in `.skills/review-code/SKILL.md` (extension `.lua`, catalog `references/lua.md`).
- Update the review-code SKILL.md frontmatter description and compatibility lines to include Lua.
- Add Lua fixture files with known defects under `tests/fixtures/` and a test verifying the rule catalog produces correct findings.

## Capabilities

### New Capabilities

- `container-lua-toolchain`: The container image provides a functional Lua toolchain — lua5.4, luajit, luarocks, and luacheck — verified at build time, so the software factory can run, lint, and statically analyze Lua codebases.
- `code-review-lua-catalog`: The review-code skill provides a Lua rule catalog covering global variable leaks, nil handling, coroutine misuse, string concatenation in hot paths, and shadowed variables, so Lua files in an audited tree are classified and scored deterministically.

### Modified Capabilities

- None.

## Impact

- `Dockerfile` — runtime stage apt-get install line and a new build-time assertion.
- `.skills/review-code/SKILL.md` — Language Support table, frontmatter description, compatibility line.
- `.skills/review-code/references/lua.md` — new rule catalog.
- `tests/fixtures/` — new Lua fixture files.
- `tests/unit/` — new test verifying the Lua rule catalog.

## Non-goals

- Adding a Lua LSP server for interactive analysis — deferred.
- Version pinning of the Lua tooling — Debian tracks stable releases.
- Any new npm packages.
