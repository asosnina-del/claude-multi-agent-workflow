#!/usr/bin/env bash
# Lint course-api with ESLint. Runs as a PostToolUse hook after Edit|Write.
# Output goes to stderr and a failure exits 2, so Claude sees the problems.
set -u

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
project_dir="$script_dir/../course-api"

if [ ! -d "$project_dir" ]; then
  echo "lint.sh: course-api directory not found at $project_dir" >&2
  exit 2
fi

cd "$project_dir" || exit 2

if [ -x ./node_modules/.bin/eslint ]; then
  eslint_cmd=(./node_modules/.bin/eslint)
elif command -v eslint >/dev/null 2>&1; then
  eslint_cmd=(eslint)
else
  echo "lint.sh: ESLint is not installed. Run 'npm install' in course-api/ to install it." >&2
  exit 2
fi

if ! "${eslint_cmd[@]}" server.js routes db tests >&2; then
  echo "lint.sh: ESLint found problems (see above). Fix them before continuing." >&2
  exit 2
fi
