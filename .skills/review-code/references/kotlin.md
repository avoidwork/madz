# Kotlin Rule Catalog

Rules for `.kt` and `.kts` files. **Severity is fixed per rule — never a judgment call.**

| ID | Category | Rule | Severity | Detection |
|----|----------|------|----------|-----------|
| SEC-001 | security | Hardcoded secret (`password`/`api_key`/`token`/`secret` = literal) | critical | `grep -rnE '(password\|api[_-]?key\|token\|secret)\s*=\s*["'"'][^"'"']+["'"']'` |
| SEC-002 | security | SQL injection (string concat in query) | high | `grep -rnE '(createQuery\|executeQuery\|prepareStatement)\s*\([^)]*\+'` |
| BUG-001 | bug | Non-null assertion (`!!`) on a nullable value | medium | `grep -rnE '\w+!!'` |
| BUG-002 | bug | Empty catch block | medium | `grep -rnE 'catch\s*\([^)]*\)\s*\{\s*\}'` |
| BUG-003 | bug | `GlobalScope` coroutine launch (missing structured concurrency) | medium | `grep -rnE 'GlobalScope\.(launch\|async)'` |
| BUG-004 | bug | Mutable property in a `data class` | medium | structural check (see below) |
| BUG-005 | bug | `==` comparing objects instead of `.equals()` | medium | structural check (see below) |
| PERF-001 | performance | Blocking I/O in a coroutine | medium | structural check (see below) |

## Structural Rules

| Rule | Detection criteria (all must hold) |
|------|-----------------------------------|
| BUG-004 | A `data class` declares a `var` property (mutable), which breaks the value-semantics contract (equals/hashCode based on current state). |
| BUG-005 | A `==` or `!=` comparison is applied to two non-primitive object references (e.g., `String`, custom objects) where `.equals()` is intended. |
| PERF-001 | A blocking call (e.g., `Thread.sleep`, `File.readText`, JDBC `executeQuery`) appears inside a `suspend` function or a coroutine body. |

## Best Practices

- **Null safety.** Prefer safe calls (`?.`) and the Elvis operator (`?:`) over the `!!` non-null assertion; `!!` throws on null and crashes production.
- **Structured concurrency.** Use `coroutineScope` / `supervisorScope` and scoped `launch`/`async`; never fire-and-forget with `GlobalScope`.
- **Data classes.** Keep properties `val` (immutable) so `equals`/`hashCode`/`copy` behave predictably.
- **Exception handling.** Catch specific exceptions, never `Exception` or `Throwable` broadly; log or re-throw, never swallow.
- **Parameterized queries.** Use bind parameters; never concatenate user input into SQL.
- **Logging.** Use a logging framework (SLF4J/Logback), not `println`.
- **Immutability.** Prefer `val` over `var`; prefer immutable collections.
