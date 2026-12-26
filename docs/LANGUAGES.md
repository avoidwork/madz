# Supported Languages

The languages madz can work with. Each is installed in the release image (see the `Dockerfile`) and has a dedicated rule catalog in the bundled `review-code` skill (`.skills/review-code/references/`), which the agent loads when auditing files of that language.

The `review-code` skill's Language Support table is the source of truth for file extensions and rule catalogs. If this document and the skill disagree, the skill is authoritative — update this document.

## Language Support

| Language | Toolchain in the image | Extensions | Rule catalog |
|----------|------------------------|------------|--------------|
| JavaScript / TypeScript | node, npm, yarn, pnpm | `.js`, `.jsx`, `.ts`, `.tsx`, `.mjs`, `.cjs` | `references/javascript.md` |
| Python | python3, pip, uv | `.py`, `.pyi` | `references/python.md` |
| Ruby | ruby, gem, bundler, rails | `.rb` | `references/ruby.md` |
| Go | golang | `.go` | `references/go.md` |
| Java | openjdk-21-jdk, maven, gradle | `.java` | `references/java.md` |
| Rust | rustc, cargo | `.rs` | `references/rust.md` |
| C / C++ | clang, clang-format, clang-tidy, cppcheck | `.c`, `.h`, `.cpp`, `.hpp`, `.cc`, `.cxx`, `.hxx` | `references/c-cpp.md` |
| Scala | scala | `.scala`, `.sbt` | `references/scala.md` |
| Lua | lua5.4, luajit, luarocks, luacheck | `.lua` | `references/lua.md` |
| Terraform | terraform, tflint | `.tf`, `.hcl` | `references/terraform.md` |
| Shell | bash | `.sh`, `.bash` | `references/shell.md` |
| Kotlin | kotlin | `.kt`, `.kts` | `references/kotlin.md` |

## How Language Support Works

- **Toolchain availability.** The release image installs each language's compiler/interpreter and tooling. The `Dockerfile` includes build-time assertions that fail the build if a toolchain is incomplete (e.g., `clang --version`, `kotlinc -version`, `lua5.4 -v`).
- **Auditing.** The bundled `review-code` skill audits a directory tree for bugs, security vulnerabilities, and performance issues. Files are classified by extension, and each language's rule catalog is loaded before auditing files of that language. See [SKILLS.md](./SKILLS.md) for the skill catalog.
- **Determinism.** Each language has a fixed rule catalog with fixed severities; overall health is a computed score. No subjective severity judgment is required.

## Adding a Language

To add a language to madz:

1. Install the toolchain in the `Dockerfile` and add a build-time assertion verifying it.
2. Add a rule catalog at `.skills/review-code/references/<language>.md`.
3. Add the language to the `review-code` skill's Language Support table in `.skills/review-code/SKILL.md`.
4. Update this document to match.
