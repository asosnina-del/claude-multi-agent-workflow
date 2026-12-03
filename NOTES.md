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
/plugin marketplace add ./
/plugin install quality-kit@asosnina-marketplace
```

## 2. Scoping decision

- `code-reviewer` has only `Read, Grep, Glob`. A reviewer must never change code, so it is not given `Write`, `Edit` or `Bash`; the limit is enforced by the tool list, not just by the prompt.
- `test-writer` uses `model: haiku`. Writing tests in an existing style is well-defined work, so the cheaper, faster model is enough. It has `Write, Edit, Bash` so it can write tests and run `npm test` and lint.

## 3. Orchestration decision

- The review and the initial tests run **in parallel** (one message, two subagents) because they don't depend on each other. The initial tests describe the code's current behavior and don't need the review.
- The regression tests run **after**, because they need the reviewer's Must fix findings as input.

## 4. What I saw when testing

Two runs are described here. The first was an earlier manual run; the second is the real `/quality-kit:quality-check` run from the installed plugin. Both targeted `course-api/routes/users.js`.

### Marketplace install (done)

I ran `/plugin marketplace add ./` and `/plugin install quality-kit@asosnina-marketplace` in a fresh session, restarted, and the installed plugin loaded. Claude's own records agree: `~/.claude/plugins/installed_plugins.json` lists `quality-kit@asosnina-marketplace` 0.1.0, installed from commit `2206632` into the plugin cache, and `known_marketplaces.json` lists the marketplace as a local directory source. I did not watch the install commands run myself; the first line above is what I was told, and the records are the cross-check.

### Command run: `/quality-kit:quality-check course-api/routes/users.js` (done)

- **Step 1, in parallel.** The command read the target, then started `code-reviewer` and `test-writer` in a single message. Both launched as background agents and ran at the same time. The command waited for both completion notices before going on.
  - `code-reviewer` (read-only) reported 3 Must fix, 5 Should fix and 3 Nits, each with file and line.
  - `test-writer` was told to describe current behavior and not fix bugs. `tests/users.test.js` already held 44 tests (31 passing, 13 failing) from the earlier manual run, so it extended the file: 16 tests added, 60 total. The 13 failures were already there and it left them alone.
- **Step 2, after both.** This step needs the reviewer's Must fix findings, so it started only once step 1 had finished. A new `test-writer` run (a second launch, not a continuation) got the 3 Must fix findings and was told to assert correct behavior and not touch application code. The file already had a regression section for all three findings, so it reused those tests and added one: "PUT /users/:id with a non-JSON Content-Type returns 400 with the { error } shape" (61 tests). Result: 48 pass, 13 fail.
- **Tests added by the command: 17** (16 in step 1, 1 in step 2), all passing. The 13 failing tests were **not** exposed by this run. They were already in `tests/users.test.js` from the earlier manual run (commit `2ea7d0e`), and the command only confirmed they still fail and mapped them to findings.
- **Report.** The command produced one report with findings, tests added (step 1 and step 2 apart) and test results. Failing tests were mapped to Must fix findings: malformed JSON returns HTML (2 tests) and PUT accepts invalid values (6 tests). The 5 store-copy failures belong to a Should fix item, not a Must fix.
- **Reviewer accuracy.** Its Must fix about `req.body` being undefined (a 500 on no body) did not reproduce on the installed Express 4: `req.body` is `{}` and the app returns 400 JSON. The no-body and non-JSON tests pass and serve as guard tests. The same inaccuracy appeared in the manual run, so a reviewer finding still needs a test to confirm it.
- **Which copy ran.** I ran `/quality-kit:quality-check` from `~/test-claude`, a folder outside this repo, so the repo's `commands/quality-check.md` was not available there and only the installed copy could run. That run used the installed copy **0.1.0**: `installPath` `/Users/a12345/.claude/plugins/cache/asosnina-marketplace/quality-kit/0.1.0`, commit `2206632`. That copy was installed before the `npm test` step was added in `3ec4f7f`, so it has no `npm test` step of its own. The command ran `code-reviewer` and `test-writer` in parallel, then the dependent regression step (the test-writer got the reviewer's one Must fix finding, the lax `POST /users` validation at `users.js:28`). The test run I recorded showed 99 tests, 81 pass and 18 fail, with exit code 1. All 18 failures are the new regression tests for that Must fix: 9 bad inputs (non-string, whitespace-only or malformed name and email), each with a "returns 400" test and a "does not store" test. `POST` still returns 201 for all of them, so the failures prove the bug. No step 1 test failed. Commit `3ec4f7f` then added the `npm test` step: the command now runs the suite itself and reports those counts instead of relying on the test-writer's claims, and its report is now Step 4. That commit also clarified the status-code rule in the `error-format` skill: `400` is for a bad request body or fields, and a malformed `:id` (non-numeric, fractional, `0`, negative) is a `404` with no separate id-format validation. After that I bumped the plugin to 0.2.0, updated the marketplace and reinstalled. `~/.claude/plugins/installed_plugins.json` now shows `installPath` `/Users/a12345/.claude/plugins/cache/asosnina-marketplace/quality-kit/0.2.0` (version 0.2.0), and `/quality-kit:quality-check` is available from outside the repo.

### Fixing the contradiction (done)

`tests/users.test.js` had a test saying PUT accepts `name: ''` (200) and another saying PUT rejects it (400). The intended behavior is that an empty name is invalid, so I changed the first test to expect 400 and to check the user is unchanged. To make `npm test` pass I also changed application code, which the command itself never does:

- `routes/users.js`: POST and PUT default `req.body` to `{}`, and PUT returns 400 for a present but null, non-string or blank `name`, and for a present but non-string or non-`x@y` `email`.
- `server.js`: an error middleware returns 400 `{ "error": "Invalid JSON body" }` for malformed JSON.
- `db/store.js`: helpers return copies, not live objects.

`npm test` in `course-api` now passes 61/61 (the 13 earlier failures included) and lint is clean. Not changed: POST still accepts a non-string name and a non-email string (two tests document that), and the other Should fix items (strict id parsing, duplicate emails, trimming) are open.

### Earlier manual run

Baseline: 5 tests, all passing. I followed `commands/quality-check.md` by hand and started the subagents directly. The reviewer returned 4 Must fix, 5 Should fix and 2 Nits, and wrongly said no tests directory existed. Step 1 took the tests from 5 to 28 and step 2 from 28 to 44, with 13 deliberate failures.

### Hook

`scripts/lint.sh` exits 0 on clean code, and ESLint warnings alone do not make it fail. In this session the `PostToolUse` hook fired from a live Edit: after I added a line that used `EMAIL_PATTERN` before defining it, the hook blocked with `'EMAIL_PATTERN' is not defined (no-undef)` and the script exited non-zero. The next edit fixed it. I did not test any other violation.

### Versioning

- 0.1.0: initial release.
- 0.2.0: adds the `npm test` step and the clarified status-code rule.
