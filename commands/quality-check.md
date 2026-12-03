---
description: Review a file or folder and add tests for it, using the code-reviewer and test-writer subagents
argument-hint: <file or folder>
---

Run a quality check on the target in $ARGUMENTS. If $ARGUMENTS is empty, ask which file or folder to check and stop.

## Step 1: review and test, at the same time

Start both subagents together, in a single message, so they run in parallel:

- **code-reviewer**: review the target. Ask for findings grouped as Must fix / Should fix / Nits, with file and line.
- **test-writer**: add tests for the target's *current behavior*. Tell it these tests describe what the code does today, so it should not try to fix bugs or change application code.

Wait until both have finished before moving on.

## Step 2: regression tests for the Must fix findings

Take the Must fix findings from the code-reviewer's report.

- If there are none, skip this step and say so in the report.
- Otherwise, give the test-writer those findings and ask it to add a regression test for each one. Each test should assert the *correct* behavior, so it fails now and passes once the bug is fixed. The test-writer should leave failing tests in place and report them, not change application code to make them pass.

## Step 3: run the suite

After all tests are written, run `npm test` in `course-api` yourself (for example `cd course-api && npm test`). Do not rely on the test-writer's claims about results. Record the actual pass/fail counts and the names of any failing tests.

## Step 4: report

Write one short report with:

- **Findings**: the reviewer's Must fix, Should fix and Nits, one line each with file and line.
- **Tests added**: file and test names from both test-writer runs, with step 1 and step 2 tests kept apart.
- **Test results**: based only on the actual `npm test` run in Step 3, give the pass/fail counts. List any failing tests and say which Must fix finding each one proves.

Do not edit application code yourself.
