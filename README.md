# quality-kit

A Claude Code plugin that reviews code and writes tests for it. One command runs a code reviewer and a test writer as a small multi-agent workflow, with a lint hook and an error-handling skill to keep routes consistent.

It is built and tested against the Express API in [`course-api/`](course-api/).

## What it does

`/quality-kit:quality-check <file or folder>` reviews the target, adds tests for its current behavior, then adds regression tests for any must-fix bugs the review found. It ends with one short report.

## Command: `/quality-kit:quality-check`

```
/quality-kit:quality-check routes/users.js
```

1. **In parallel:** the `code-reviewer` reviews the target while the `test-writer` adds tests for its current behavior.
2. **After both finish:** the reviewer's *Must fix* findings go to the `test-writer`, which adds a regression test for each. These assert the correct behavior, so they fail until the bug is fixed. Skipped if there are no Must fix findings.
3. **Report:** findings, tests added (step 1 and step 2 listed separately) and test results.

The command never edits application code.

## Subagents

| Agent | Use it to | Tools | Model |
| --- | --- | --- | --- |
| `code-reviewer` | Review code, check a route, or look for bugs before a PR. Returns findings grouped as Must fix / Should fix / Nits, with file and line. | Read, Grep, Glob (read-only) | sonnet |
| `test-writer` | Add or improve tests for a route or function. Writes tests in `course-api/tests/`, runs them, and reports what was added and whether they pass. | Read, Grep, Glob, Write, Edit, Bash | haiku |

`test-writer` follows the project's existing test style: Node's built-in test runner (`node:test`) with `supertest`. It does not use Jest.

## Skill: `error-format`

Loads when you write or change a route's error handling or validation. It describes course-api's conventions: errors are JSON shaped `{ "error": "message" }`, `400` for bad input, `404` for a missing record, validation in the route before touching the store, and a test for each error path.

## Hook: lint after edits

`hooks/hooks.json` registers a `PostToolUse` hook on `Edit|Write` that runs `scripts/lint.sh` through `${CLAUDE_PLUGIN_ROOT}`. The script runs ESLint on `course-api` (`server.js routes db tests`).

- Lint problems are shown in full and the script exits `2`, so Claude sees them and can fix them.
- If ESLint isn't installed, it prints a message telling you to run `npm install` in `course-api/` and exits `2`.
- It lints all of `course-api` after any edit or write, including edits to files outside it.

## Install

First install the API's dependencies once, so the lint hook and tests work:

```bash
cd course-api && npm install
```

**Try it locally** from the repo root:

```bash
claude --plugin-dir .
```

Run `/reload-plugins` to pick up edits.

**Install from the marketplace.** From the repo root, in Claude Code:

```
/plugin marketplace add ./
/plugin install quality-kit@asosnina-marketplace
```

Restart Claude Code afterwards. To install from GitHub instead, use `/plugin marketplace add asosnina-del/claude-multi-agent-workflow`, then the same install command.

## Layout

```
.claude-plugin/plugin.json   manifest (name, version)
agents/                      code-reviewer.md, test-writer.md
commands/                    quality-check.md
skills/error-format/         SKILL.md
hooks/hooks.json             PostToolUse lint hook
scripts/lint.sh              ESLint runner used by the hook
course-api/                  the Express API the plugin is tested against
```
