# Scala Rule Catalog

Rules for `.scala` and `.sbt` files. **Severity is fixed per rule — never a judgment call.**

| ID | Category | Rule | Severity | Detection |
|----|----------|------|----------|-----------|
| SEC-001 | security | Hardcoded secret (`password`/`api_key`/`token`/`secret` = literal) | critical | `grep -rnE '(password\|api[_-]?key\|token\|secret)\s*=\s*["\'"'][^"\'"']+["\'"']'` |
| SEC-002 | security | SQL injection (string concat in query) | high | `grep -rnE '(createQuery\|executeQuery\|prepareStatement)\s*\([^)]*\+'` |
| BUG-001 | bug | Option dereference (`.get` on an Option without a safe accessor) | high | `grep -rnE '\.get\s*\(\)'` |
| BUG-002 | bug | Non-exhaustive pattern match | medium | structural check (see below) |
| BUG-003 | bug | Implicit conversion (unbounded `implicit def`) | medium | `grep -rnE 'implicit\s+def\s+\w+'` |
| BUG-004 | bug | Mutable state in concurrent code (`var` in a shared context) | medium | structural check (see below) |
| BUG-005 | bug | Resource not managed with `using`/`try-finally` | medium | structural check (see below) |
| BUG-006 | bug | `null` used instead of `Option` | medium | `grep -rnE '\bnull\b'` |
| PERF-001 | performance | `var` in a hot path (avoidable mutation) | low | structural check (see below) |

## Structural Rules

| Rule | Detection criteria (all must hold) |
|------|-----------------------------------|
| BUG-002 | A `match` expression does not cover all cases of a sealed trait or `Option`/`Either` without a wildcard `_` or `case _`. |
| BUG-004 | A `var` is declared in a class/object that is shared across threads (e.g., a singleton `object` or a `var` in a `Future`/`Actor` context) without synchronization. |
| BUG-005 | A resource (file, connection, lock) is acquired without a `using` block or `try-finally` to release it. |
| PERF-001 | A `var` is mutated in a tight loop where a `val` or immutable collection would suffice. |

## Best Practices

- **Option handling.** Use `map`, `flatMap`, `getOrElse`, or pattern matching instead of `.get`; never call `.get` on an Option without a guard.
- **Pattern matching.** Make matches exhaustive; use a wildcard `_` or `case _` for sealed traits and `Option`/`Either`.
- **Implicits.** Limit implicit conversions to well-defined scope; prefer type classes and explicit conversions.
- **Immutability.** Prefer `val` and immutable collections; avoid `var` in shared/concurrent code.
- **Resource management.** Use `using` (Scala 2.13+/3) or `try-finally` to release resources.
- **Null safety.** Use `Option` instead of `null`; avoid `null` in public APIs.
- **Static analysis.** Run `scalac -Xlint` and `scalafix`; format with `scalafmt`.
