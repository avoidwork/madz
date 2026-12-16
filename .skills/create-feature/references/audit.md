# Audit (Specs & Implementation)

Both the spec audit (Step 5) and the implementation audit (Step 9) use the same structured-decision pattern. Read the relevant documents, perform the four checks, write findings to `/tmp/${SESSION_ID}-audit-results.md`, and iterate up to 3 times.

## Step 5: Audit Specs Against Goals

Read the detailed goals from `/tmp/${SESSION_ID}-feature-goals.md` and the generated spec documents (proposal.md, design.md, tasks.md, and any spec deltas).

Perform a thorough audit:

1. **Coverage audit:** Does every detailed goal have corresponding requirements in the specs?
2. **Fidelity audit:** Do the specs faithfully represent the original intent of each goal?
3. **Completeness audit:** Are there missing requirements, edge cases, or acceptance criteria not captured?
4. **Consistency audit:** Do the tasks in tasks.md map to the requirements in the specs?

Write audit findings to `/tmp/${SESSION_ID}-audit-results.md`.

**Structured decision:** If the harness provides a structured-decision tool (e.g., `decision`), use it to decide whether errors remain before iterating. Pass the audit findings as state.

```
Question: "Do the specs faithfully cover all goals with no errors?"
Type: noul
Criteria:
  false = missing requirements, fidelity gaps, or task-spec mismatch
  true  = all goals covered, faithful, complete, consistent
Example answer: false
```

**Important:** The `noul` type returns a *single float in [0,1]*, not a label — it is the probability of `true`. Interpret it as: `≥ 0.6` → true (no errors, proceed), `≤ 0.4` → false (errors remain, iterate), between → unknown. Fall back to manual review if no decision tool is available.

**If errors are found:**
- Fix the spec documents to address each finding
- Update tasks.md if task-to-spec mapping is broken
- Re-audit (increment iteration count)
- Repeat until no errors remain or 3 iterations are exhausted

**If no errors are found:**
- Proceed to Step 6

## Step 9: Audit Results Against Specs & Goals

Read the original goals from `/tmp/${SESSION_ID}-feature-goals.md` and the spec documents. Audit the implemented results:

1. **Goal fulfillment:** Does the implementation satisfy every detailed goal?
2. **Spec compliance:** Does the code match the requirements in the spec documents?
3. **Task completion:** Were all tasks in tasks.md actually implemented correctly?
4. **Quality check:** Are there any obvious issues, missing edge cases, or inconsistencies?

Write audit findings to `/tmp/${SESSION_ID}-audit-results.md` (overwrite previous results).

**The audit-results file MUST end with a `## Verdict` section.** This is a machine-readable signal consumed by downstream skills (e.g., `scan-issues` reads it to decide whether to enable auto-merge). The verdict must state clearly whether the audit passed or failed, e.g.:

```
## Verdict

No errors found. All goals fulfilled, spec-compliant, tasks complete.
```

or, when errors remain:

```
## Verdict

Errors found. <summary of remaining issues>.
```

**Structured decision:** If the harness provides a structured-decision tool (e.g., `decision`), use it to decide whether errors remain before iterating. Pass the audit findings as state.

```
Question: "Does the implementation satisfy every goal with no errors?"
Type: noul
Criteria:
  false = missing goals, spec violations, incomplete tasks, or quality issues
  true  = all goals fulfilled, spec-compliant, tasks complete, no obvious issues
Example answer: false
```

**Important:** The `noul` type returns a *single float in [0,1]*, not a label — it is the probability of `true`. Interpret it as: `≥ 0.6` → true (no errors, proceed), `≤ 0.4` → false (errors remain, iterate), between → unknown. Fall back to manual review if no decision tool is available.

**If errors are found:**
- Fix the code to address each finding
- Re-verify tests and lint pass
- Re-audit (increment iteration count)
- Repeat until no errors remain or 3 iterations are exhausted

**If no errors are found:**
- Proceed to Step 10
