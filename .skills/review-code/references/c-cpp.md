# C/C++ Rule Catalog

Rules for `.c`, `.h`, `.cpp`, `.hpp`, `.cc`, `.cxx`, and `.hxx` files. **Severity is fixed per rule — never a judgment call.**

| ID | Category | Rule | Severity | Detection |
|----|----------|------|----------|-----------|
| SEC-001 | security | Hardcoded secret (`password`/`api_key`/`token`/`secret` = literal) | critical | `grep -rnE '(password\|api[_-]?key\|token\|secret)\s*=\s*["'"'][^"'"']+["'"']'` |
| SEC-002 | security | SQL injection (string concat in query) | high | `grep -rnE '(query\|execute\|sqlite3_\|mysql_\|pq_\|pg_\|printf)\s*\([^)]*\+'` |
| SEC-003 | security | Format string vulnerability (user-controlled format) | high | `grep -rnE '\b(printf\|fprintf\|sprintf\|snprintf\|syslog)\s*\([^,)]*[^"'"']'` |
| SEC-004 | security | Unsafe `strcpy`/`strcat`/`sprintf` (unbounded copy) | high | `grep -rnE '\b(strcpy\|strcat\|sprintf)\s*\('` |
| BUG-001 | bug | Buffer overflow (fixed-size array indexed by unchecked input) | critical | `grep -rnE '\b(char\|int\|float\|double)\s+\w+\s*\[[0-9]+\]\s*;'` |
| BUG-002 | bug | Use-after-free (pointer used after `free`) | critical | structural check (see below) |
| BUG-003 | bug | Double-free (same pointer freed twice) | critical | structural check (see below) |
| BUG-004 | bug | Integer overflow (arithmetic on signed/unsigned without bounds check) | high | `grep -rnE '\b(int\|long\|size_t\|unsigned)\s+\w+\s*[+\-*/]='` |
| BUG-005 | bug | Uninitialized variable used | medium | structural check (see below) |
| BUG-006 | bug | `malloc`/`calloc`/`realloc` without null check | medium | `grep -rnE '\b(malloc\|calloc\|realloc)\s*\('` |
| BUG-007 | bug | `goto` used for control flow | low | `grep -rnE '\bgoto\s+\w+'` |
| BUG-008 | bug | `strcmp`/`strncmp` on non-null-terminated buffer | medium | structural check (see below) |
| PERF-001 | performance | `memcpy`/`memmove` with variable size in hot path | low | `grep -rnE '\b(memcpy\|memmove)\s*\('` |
| PERF-002 | performance | `printf`/`fprintf` in a loop | low | structural check (see below) |

## Structural Rules

| Rule | Detection criteria (all must hold) |
|------|-----------------------------------|
| BUG-002 | A pointer is dereferenced after a `free(p)` call in the same function without an intervening reassignment or `return`. |
| BUG-003 | The same pointer is passed to `free(p)` more than once in the same function without an intervening reassignment. |
| BUG-005 | A local variable is declared without initialization and read before any assignment on all paths. |
| BUG-008 | A `strcmp`/`strncmp`/`strlen` call is made on a buffer that is not guaranteed to be null-terminated. |
| PERF-002 | A `printf`/`fprintf`/`puts` call appears inside a loop body. |

## Best Practices

- **Memory safety.** Prefer `std::vector`/`std::string` (C++) or checked bounds; avoid raw `malloc`/`free` and unbounded `strcpy`/`sprintf`. Always null-check allocations.
- **Ownership.** Use RAII (C++) and smart pointers (`std::unique_ptr`, `std::shared_ptr`); never free a pointer twice or use it after free.
- **Bounds checking.** Validate all indices and sizes before array access; use `snprintf`/`strncpy` with explicit lengths.
- **Integer safety.** Use fixed-width types (`int32_t`, `uint64_t`) and check for overflow before arithmetic; avoid signed/unsigned mixing.
- **Format strings.** Never pass user-controlled input as a format string; use `"%s"` with the value as an argument.
- **Undefined behavior.** Avoid uninitialized reads, out-of-bounds access, and signed overflow; compile with `-Wall -Wextra -Werror`.
- **Static analysis.** Run `clang-tidy` and `cppcheck`; format with `clang-format`.
