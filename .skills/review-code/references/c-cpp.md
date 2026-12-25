# C/C++ Rule Catalog

Rules for `.c`, `.h`, `.cpp`, `.hpp`, `.cc`, `.cxx`, and `.hxx` files. **Severity is fixed per rule — never a judgment call.**

| ID | Category | Rule | Severity | Detection |
|----|----------|------|----------|-----------|
| SEC-001 | security | Hardcoded secret (`password`/`api_key`/`token`/`secret` = literal) | critical | `grep -rnE '(password\|api[_-]?key\|token\|secret)\s*=\s*"[^"]+"'` |
| SEC-002 | security | Command injection (`system()` / `popen()` with non-literal argument) | critical | `grep -rnE '\b(system\|popen)\s*\('` |
| SEC-003 | security | Format string vulnerability (non-literal format argument) | high | `grep -rnE '\b(printf\|sprintf\|fprintf\|vprintf)\s*\(\s*[^",)]*\s*[,)]'` |
| BUG-001 | bug | Unsafe string/buffer function (`strcpy`, `strcat`, `sprintf`, `gets`, `vsprintf`) | high | `grep -rnE '\b(strcpy\|strcat\|sprintf\|gets\|vsprintf)\s*\('` |
| BUG-002 | bug | Unchecked `malloc`/`realloc`/`calloc` return (no NULL check) | high | structural check (see below) |
| BUG-003 | bug | Use-after-free / double-free (`free()` then reuse, or repeated `free()`) | high | structural check (see below) |
| BUG-004 | bug | Resource leak (fd/`malloc` without matching close/free on all paths) | high | structural check (see below) |
| BUG-005 | bug | Integer overflow in allocation size (`malloc(n * sizeof(T))` without bounds check) | medium | `grep -rnE '\b(malloc\|realloc\|calloc)\s*\([^)]*\*'` |
| BUG-006 | bug | Unbounded recursion (recursive function without visible base case) | medium | structural check (see below) |
| PERF-001 | performance | Repeated allocation in loop (`malloc`/`new` inside a loop body) | medium | structural check (see below) |
| PERF-002 | performance | Pass-by-value of large struct/class (no `const &`) | low | `grep -rnE '\b(void\|int\|bool)\s+\w+\s*\(\s*[A-Z]\w+\s+\w+\s*[,)]'` |

## Structural Rules

| Rule | Detection criteria (all must hold) |
|------|-----------------------------------|
| BUG-002 | A `malloc`/`realloc`/`calloc` result is assigned and then dereferenced without an intervening NULL/`nullptr` check on every path. |
| BUG-003 | A pointer is passed to `free`/`delete` and is subsequently dereferenced or passed to `free`/`delete` again, with no reassignment in between. |
| BUG-004 | A resource (`FILE *`, socket fd, `malloc` block) is acquired and at least one control-flow path reaches return without releasing it. |
| BUG-006 | A function calls itself and no branch in its body terminates the recursion unconditionally. |
| PERF-001 | An allocation appears inside a `for`/`while`/`do` loop body and is not hoisted or reused across iterations. |

## Best Practices

- **Memory safety.** Prefer `std::vector`, `std::string`, and smart pointers (`std::unique_ptr`, `std::shared_ptr`) over raw `new`/`delete`/`malloc`/`free`.
- **Bounds.** Use bounded alternatives (`snprintf`, `strncpy`, `std::array`, `std::span`) instead of `strcpy`/`strcat`/`sprintf`/`gets`.
- **Ownership.** Make ownership explicit; prefer RAII so resources release on every path, including exceptions.
- **Unchecked input.** Validate all lengths and indices derived from external input before use.
- **Diagnostics.** Build with `-Wall -Wextra` and treat warnings as errors; run `clang-tidy` and `cppcheck` before review.
- **Formatting.** Run `clang-format` with the project's `.clang-format` configuration.
- **Headers.** Guard headers with `#pragma once` or include guards; keep declarations minimal.
- **No UB.** Avoid undefined behavior — signed overflow, strict-aliasing violations, out-of-bounds access, and uninitialized reads.