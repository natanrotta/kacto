---
name: check
description: Plan checks from the full diff and run the selected profile.
---

Apply CLAUDE.md §4 in the task worktree on the pinned Node version.

1. Run `yarn validate:plan`. Include new and unstaged files. Investigate missing tests or consumers. Escalate uncertainty to full regression.
2. During editing run `yarn validate:dev` or the failing spec plus its dependencies. Check formatting of edited files against the relevant package conventions.
3. At PR time run `yarn validate:pr` once for the final revision. Use `--full` when risk exceeds the plan. Preserve mandatory security, migration and acceptance checks. Pass the result to finish-task without replaying it.
4. Diagnose the first failure. Preserve tests and assertions. Repeat checks affected by fixes. Distinguish an infrastructure outage from a product failure.
5. Report changed scope, failures, retries, duration and location of private diagnostics. Keep raw logs and secrets out of the model context.

Use `docs/validation.md` for the separate trusted release path. Never publish from a check.
