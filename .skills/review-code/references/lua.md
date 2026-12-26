# Lua Rule Catalog

Rules for `.lua` files. **Severity is fixed per rule — never a judgment call.**

| ID | Category | Rule | Severity | Detection |
|----|----------|------|----------|-----------|
| SEC-001 | security | Hardcoded secret (`password`/`api_key`/`token`/`secret` = literal) | critical | `grep -rnE '(password\|api[_-]?key\|token\|secret)\s*=\s*["\'"'][^"\'"']+["\'"']'` |
| SEC-002 | security | SQL injection (string concat in query) | high | `grep -rnE '(query\|execute\|sqlite3_\|mysql_)\s*\([^)]*\.\.'` |
| BUG-001 | bug | Global variable leak (assignment to undeclared global) | high | `grep -rnE '^\s*[a-z_][a-zA-Z0-9_]*\s*=\s*[^=]'` |
| BUG-002 | bug | Unsafe nil access (indexing a possibly-nil value) | high | structural check (see below) |
| BUG-003 | bug | Coroutine misuse (`coroutine.resume` without `coroutine.yield` guard) | medium | structural check (see below) |
| BUG-004 | bug | String concatenation in a loop (hot path) | medium | structural check (see below) |
| BUG-005 | bug | Shadowed local variable (redeclared in same scope) | medium | structural check (see below) |
| BUG-006 | bug | `pcall`/`xpcall` without error handling | medium | `grep -rnE '\b(pcall\|xpcall)\s*\('` |
| PERF-001 | performance | String concatenation with `..` in a loop | low | `grep -rnE '\.\.'` |
| PERF-002 | performance | Unbounded `while true` loop | low | `grep -rnE '\bwhile\s+true\b'` |

## Structural Rules

| Rule | Detection criteria (all must hold) |
|------|-----------------------------------|
| BUG-002 | A table index or field access (`t[k]` or `t.k`) is performed on a value that is not guaranteed to be non-nil on all paths. |
| BUG-003 | A `coroutine.resume` call is made without a matching `coroutine.yield` guard in the coroutine body. |
| BUG-004 | A `..` concatenation appears inside a loop body without an accumulator (e.g., building a string in a loop). |
| BUG-005 | A local variable is declared with the same name as an enclosing local in the same function scope. |

## Best Practices

- **Globals.** Declare locals with `local`; never assign to an undeclared global. Use a module table or `_G` explicitly when globals are intended.
- **Nil safety.** Check for nil before indexing tables; use `and`/`or` short-circuit or `type()` guards.
- **Coroutines.** Always pair `coroutine.resume` with a `coroutine.yield` and check the resume return status.
- **String building.** Use `table.concat` for building strings in loops instead of `..` concatenation.
- **Shadowing.** Avoid redeclaring a local with the same name as an enclosing local; use distinct names.
- **Error handling.** Use `pcall`/`xpcall` and handle the returned status; never swallow errors silently.
- **Static analysis.** Run `luacheck`; format with `luafmt` or `lua-format`.
