#!/usr/bin/env bash
# Test coverage gate.
#
# Compares the current branch against origin/develop and refuses to
# proceed if a new (added/modified) backend source file lacks its
# co-located *.spec.ts.
#
# Designed to be invoked from /finish-task (or as a Stop hook).
# Exit 2 = block. Exit 0 = pass. Stderr is shown to the agent.
#
# Files that REQUIRE specs:
#   *.use-case.ts       → *.use-case.spec.ts
#   *.entity.ts         → *.entity.spec.ts
#   *.dto.ts            → *.dto.spec.ts
#   *.controller.ts     → *.controller.spec.ts
#
# Files in src/test/ (mocks) and any */test/ (factories) + *.factory.ts/*.mock.ts are exempt.

set -uo pipefail

# Resolve repo root (worktree)
root="$(git rev-parse --show-toplevel 2>/dev/null || true)"
if [ -z "$root" ]; then
  echo "[coverage-gate] Not inside a git repo." >&2
  exit 1
fi

cd "$root" || exit 1

# Merge base, commits, index, working copy and new files. Fail closed on Git errors.
changed="$(node scripts/validate.mjs files)" || exit 1
if [ -z "$changed" ]; then
  exit 0
fi

missing=()

while IFS= read -r f; do
  [ -z "$f" ] && continue

  [[ "$f" == apps/api/src/* ]] || continue
  # Skip test files, factories, mocks
  [ -f "$f" ] || continue # added on the branch, deleted or renamed since
  case "$f" in
    *.spec.ts|*.test.ts) continue ;;
    */test/*|*.factory.ts|*.mock.ts) continue ;;
  esac

  # Determine expected spec
  spec=""
  case "$f" in
    *.use-case.ts)   spec="${f%.use-case.ts}.use-case.spec.ts" ;;
    *.entity.ts)     spec="${f%.entity.ts}.entity.spec.ts" ;;
    *.dto.ts)        spec="${f%.dto.ts}.dto.spec.ts" ;;
    *.controller.ts) spec="${f%.controller.ts}.controller.spec.ts" ;;
    *) continue ;;
  esac

  if [ ! -f "$spec" ]; then
    missing+=("$f → expected: $spec")
  fi
done <<< "$changed"

if [ "${#missing[@]}" -gt 0 ]; then
  {
    echo ""
    echo "❌ Test coverage gate failed."
    echo ""
    echo "The following backend files were added/modified but have no co-located *.spec.ts:"
    echo ""
    for entry in "${missing[@]}"; do
      echo "  - $entry"
    done
    echo ""
    echo "Backend unit tests are mandatory in this project (see CLAUDE.md and .claude/patterns/backend.md § Tests)."
    echo "Create the specs (use the /test skill) and re-run /finish-task."
    echo ""
    echo "If a test is genuinely not required for a specific file (rare), invoke /finish-task with"
    echo "argument 'skip-coverage-gate=<file>' and document the reason in the PR body."
  } >&2
  exit 2
fi

exit 0
