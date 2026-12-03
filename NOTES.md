# quality-kit notes

## 1. What quality-kit does and how to install it

quality-kit is a Claude Code plugin for reviewing code and adding tests for it. It contains:

- `/quality-check <file or folder>`: a command that runs the two subagents below and writes one report.
- `code-reviewer` subagent: read-only review, findings grouped as Must fix / Should fix / Nits.
- `test-writer` subagent: writes `node:test` + `supertest` tests in the style of `course-api/tests/users.test.js`.
- `error-format` skill: guidance for API error handling and validation (`{ "error": "message" }`).
- A `PostToolUse` hook on `Edit|Write` that runs `scripts/lint.sh` (ESLint on `course-api`).

Install:

```
/plugin marketplace add asosnina-del/claude-multi-agent-workflow
/plugin install quality-kit@asosnina-marketplace
```

## 2. Scoping decision

- `code-reviewer` has only `Read, Grep, Glob`. A reviewer must never change code, so it is not given `Write`, `Edit` or `Bash`; the limit is enforced by the tool list, not just by the prompt.
- `test-writer` uses `model: haiku`. Writing tests in an existing style is well-defined work, so the cheaper, faster model is enough. It has `Write, Edit, Bash` so it can write tests and run `npm test` and lint.

## 3. Orchestration decision

- The review and the initial tests run **in parallel** (one message, two subagents) because they don't depend on each other. The initial tests describe the code's current behavior and don't need the review.
- The regression tests run **after**, because they need the reviewer's Must fix findings as input.

## 4. What I saw when testing

Target: `course-api/routes/users.js`. Baseline before the run: 5 tests, all passing, lint clean.

**Command / orchestration.** I followed the steps in `commands/quality-check.md` by hand, starting the subagents directly (I did not type `/quality-check`). Step 1 started the reviewer and test-writer together; step 2 started the test-writer again with the Must fix findings.

**code-reviewer.** It returned 4 Must fix, 5 Should fix and 2 Nits, with file and line. It said it found no tests directory, which was wrong: `course-api/tests/users.test.js` exists. Its "missing tests" item was therefore unreliable. Its Must fix #1 (no body gives a 500) was also wrong on the installed Express 4.22.3, where `req.body` is `{}` and the app returns 400 JSON. The test-writer caught this when asked to verify each finding.

**test-writer, step 1.** Added 23 tests for current behavior (5 to 28). `npm test` passed 28/28, lint clean, no application code changed. It locked in three questionable behaviors as-is: duplicate emails accepted on POST, PUT accepting `name: ''` while POST rejects it, and PUT validating the body before looking up the user.

**test-writer, step 2.** Added 16 regression tests (28 to 44). Result: 31 pass, 13 fail. The failures prove three confirmed findings:

- Malformed JSON body returns an HTML 400, not `{ "error" }` (2 tests: POST and PUT).
- PUT accepts `name: null`, `''`, `123`, `email: {}` and `'notanemail'` with 200 (6 tests).
- `db/store.js` returns live objects, so callers can mutate the store (5 tests).

Three tests for the retracted finding pass as guard tests. The older test "PUT /users/:id currently accepts an empty-string name" asserts the buggy behavior and will fail once the PUT validation is fixed; it should then be changed to expect 400. No application code was fixed in this branch, so those 13 failures are deliberate.

**Hook.** I ran `scripts/lint.sh` directly. It exits 0 on clean code. With a deliberately added unused variable (in a temporary copy, not the repo) ESLint reported a `no-unused-vars` warning and the script still exited 0, since ESLint warnings are not errors. I did not observe it fire from a live Edit/Write in the session, and I did not test an error-level violation.

**Marketplace install.** I did not run `/plugin marketplace add` or `/plugin install` in this session. What I checked: `claude plugin validate .` passes with one warning (the README has no install line), and the `quality-kit:code-reviewer`, `quality-kit:test-writer` and `quality-kit:*` skills are already available in this session. The README install-line warning is unresolved.
