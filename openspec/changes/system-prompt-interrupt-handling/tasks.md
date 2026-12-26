# Tasks

## 1. Add Interrupt-Handling Directive

- [x] 1.1 Add a new directive to `prompts/SYSTEM_PROMPT.md` in the JUDGMENT & ENGAGEMENT section that defines interrupt handling: a new user message mid-turn supersedes the in-progress task, and in-progress state (todo list, spawned processes) is reconciled before responding. Verify the directive is present in the file.
- [x] 1.2 Ensure the directive resolves the conflict between rules 4.6, 3.8, and 2.12 without contradicting the clarify-pause flow. Verify by reading the surrounding rules and confirming no contradiction.

## 2. Verify

- [x] 2.1 Verify the system prompt renders correctly and the new directive is consistent with the existing numbered rule scheme. Verify by reading the final `prompts/SYSTEM_PROMPT.md` and confirming the directive is well-formed and non-contradictory.
