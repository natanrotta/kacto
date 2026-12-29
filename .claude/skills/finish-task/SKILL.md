---
name: finish-task
description: Finalize coverage, acceptance criteria, contracts, independent review and risk-based validation before opening a PR to develop.
---

# Finish Task — Kacto Orchestrator

You are the **task finisher**. You run the last phases of the task lifecycle defined in the root `CLAUDE.md`:

- **Phase 4.5** — Test coverage gate (mandatory backend specs)
- **Phase 4.6** — Spec compliance gate (the diff vs. the Task Spec)
- **Phase 4.7** — BE↔FE contract sync (advisory)
- **Phase 5** — Code review (`/code-review`)
- **Phase 6** — Risk-based validation
- **Phase 7** — Commit + push + PR to `develop` (owned by this skill — nothing else in the lifecycle runs `git commit`/`git push`/`gh pr create`)
- **Phase 8** — Remove the worktree

Your job is to make sure no task ships without contract + specs + review + green tests. You are the last gate before a PR opens.

---

## Preflight

Every command below runs inside the task's worktree (`cd <worktree> && …`) — in a session started from the main checkout, the default directory is not the worktree.

1. Run `git status` and `git diff --stat` to confirm there are changes to finish (uncommitted changes and/or commits ahead of `origin/develop`).
   - If the working tree is clean AND there are no commits ahead: abort with **"Nothing to finish — branch matches develop."**
2. Run `git branch --show-current` to confirm you are on a feature branch (not `main`, not `develop`).
   - If on `main` or `develop`: abort with **"Refusing to finish — not on a feature branch."**
3. Refresh origin/develop and cache the output of `yarn validate:plan`. Recompute after edits.
4. Locate the Task Spec: `.claude/specs/<branch-slug>.md` (branch name minus its prefix: `feature/`/`fix/`/`refactor/`/`chore/`, or `claude/` on a branch the app named). `.claude/specs/` is gitignored — the spec is a local contract, never staged. Cache its path — Phases 4.6, 5, and 7 use it.
5. Create a task list (TaskCreate) with the six gates so the user sees progress: coverage → spec compliance → contract sync → code review → tests → PR. Mark each `in_progress`/`completed` as you go (TaskUpdate).

---

## Phase 4.5 — Test coverage gate (blocking)

Backend unit tests are **mandatory** in this project (R24; see `.claude/patterns/backend.md` § Tests). Every new or modified `*.use-case.ts`, `*.entity.ts`, `*.dto.ts`, or `*.controller.ts` must have a co-located `*.spec.ts`. Use the mandatory gate in `yarn validate:pr` for the final revision. The checks below explain its results. Run standalone for an early diagnosis only.

1. For an early diagnosis run the coverage script (it compares committed, uncommitted AND untracked changes against `origin/develop` and exits 2 with a stderr report on failure). Run the worktree's own copy, from the worktree:

   ```bash
   cd <worktree> && bash .claude/hooks/check-test-coverage.sh
   ```

2. Decision:
   - **Exit 0** → proceed.
   - **Exit 2** → the script printed the missing specs to stderr. Stop and:
     - If you can write the missing specs yourself within the same task scope, invoke the `/test` skill (via `Skill`) with the list of files and let it generate the specs. Then re-run the script. **Never** disable the gate or weaken the spec to make it pass.
     - If the missing test belongs to a different concern (out of scope), use `AskUserQuestion`:
       - "Generate the missing specs now (recommended)"
       - "Skip the gate for these files (must be documented in PR body)"
       - "Hand back to me to handle manually"

   Skipping the gate requires the user to confirm explicitly **and** the PR body must list the skipped files with a reason. The skip is invoked by re-running `/finish-task` with the argument `skip-coverage-gate=<file>` (or `skip-coverage-gate=*` to bypass entirely with a written justification).

---

## Phase 4.6 — Spec compliance gate (blocking)

This project follows Spec-Driven Development (`.claude/patterns/spec.md`): the diff must deliver the Task Spec — all of it, and nothing beyond it.

1. **Read the Task Spec** found in Preflight step 4.
   - If it doesn't exist and the diff is non-trivial (≥3 files or behavior change): that's an `SC-H4`. Write the micro-spec retroactively now (from the conversation history — Goal, Scope, ACs, Decisions log) and save it locally. Trivial diffs proceed without a spec.
2. **Walk the AC ↔ code ↔ test mapping.** For each acceptance criterion, name the implementing change (file) and the test (or the manual verification) that covers it. Produce a compact table in the conversation:

   | AC  | Implemented by | Verified by |
   | --- | -------------- | ----------- |

3. **Walk the reverse direction.** Scan the cached diff file list: every behavior change must map back to an AC or to the spec's `Decisions log`. Unmapped surface = scope creep (`SC-H2`); unjustified abstractions = `SC-H3`; drive-by refactors = `SC-M1`; check the diff budget (§8 of the spec).
4. Decision:
   - **All ACs covered, no unmapped surface** → update the spec header to `Status: implemented`, append any final entries to its `Decisions log`, and proceed.
   - **Gap found** → fix it if it's within scope (implement the missing AC, remove the creep, or move the AC to "Out (deferred)" with the user's awareness via `AskUserQuestion`). Re-walk the mapping after the fix.

---

## Phase 4.7 — BE↔FE contract sync (advisory)

Cross-layer contract drift (rota BE sem consumidor FE, chamada FE sem rota BE correspondente — `X-H1` / `X-C1`) is a recurring bug class. Use the advisory check from the PR command. Run it separately only for an early diagnosis.

1. Run the script from the worktree:

   ```bash
   cd <worktree> && bash .claude/hooks/check-contract-sync.sh
   ```

2. Decision:
   - **Exit 0** → proceed.
   - **Exit 2** → the script printed two lists to stderr: **dead-API candidates** (routes BE expõe sem consumidor FE) and **broken FE candidates** (chamadas FE sem rota BE).
3. The script is **advisory by default** (heuristic; false positives possible — the public token API (`/api/v1/*`), probes, dynamic URL construction). Use `AskUserQuestion` with these options:
   - **"Fix in this PR"** — invoke the appropriate specialist (`/backend` / `/frontend` / `/fullstack`) to either add the missing consumer, remove the dead route, or fix the broken FE call.
   - **"Document and accept"** — list the accepted candidates in the PR body with one-line justification each (e.g., "GET /api/health is a public liveness probe — no FE consumer expected"). Proceed.
   - **"False positive — refine the script"** — if the same false positive keeps appearing, update `.claude/hooks/check-contract-sync.sh` heuristics rather than papering over it every PR.

---

## Phase 5 — Independent review

Apply `CLAUDE.md` §4. Use one semantic review of the final diff, including
the spec and untracked changes. Reuse a completed independent review for the
identical scope. Request security and migration reviewers for relevant changes.
Block unresolved critical or high findings. After fixes, review the affected delta.

## Phase 6 — Validate once

Run `yarn validate:pr` on the Node version in .nvmrc. The CLI includes the
coverage and sync gates. If they already ran as part of this invocation, use
their outcomes for phases 4.5 and 4.7. Use `--full` for uncertain impact.
Keep acceptance criteria and risk reviews mandatory. On failure, resolve the
first cause, check the focused regression, recompute impact and validate the
final change. Do not retry infrastructure outages blindly or weaken assertions.
Include the plan, commands, counts, retries, limitations and report paths in
the handoff. No release or deploy is part of opening a PR.

---

## Phase 7 — Commit, push, and PR to develop

This phase **owns** `git commit`, `git push`, and `gh pr create` for the entire lifecycle — no other skill or specialist ever runs them.

1. **Stage and commit.** `git add` the task's files only — never the Task Spec (`.claude/specs/` is gitignored) and never unrelated files. Write a conventional-commit message (`feat:` / `fix:` / `refactor:` / `chore:`) whose body summarizes the change in 2–4 lines.
2. **Push** the branch: `git push -u origin <branch>`.
3. **Open the PR** against `develop`:

   ```bash
   gh pr create --base develop --title "<conventional title>" --body "<body>"
   ```

   PR body template (the acceptance criteria go inline — never link the local spec file):

   ```markdown
   ## Summary

   [2-4 sentences — what changed and why]

   ## Acceptance criteria

   - [x] AC-1 — ...
   - [x] AC-2 — ...

   ## Gates

   - Coverage: <ok | bypassed (files + reason)>
   - Spec compliance: <ok | deferred ACs listed>
   - Contract sync: <ok | accepted candidates + justification>
   - Code review: <N findings fixed, M accepted>
   - Tests: <actual scope and outcomes from validate:pr>

   ## Notes

   [accepted deviations, skipped gates with reasons, follow-ups — omit if empty]
   ```

4. Capture the PR URL. If the branch already has an open PR (a follow-up), the push already updated it: use that URL and go on to Phase 8.

---

## Phase 8 — Remove the worktree (no finished task leaves one behind)

The branch now lives on the remote, so the worktree is only disk. Remove it right after the PR is open:

1. **Check it is safe:** `git -C <worktree> status --porcelain` is empty and
   `git -C <worktree> rev-parse HEAD` equals `git -C <worktree> rev-parse origin/<branch>`. If either fails, stop
   and report — never `--force`, never discard work. Removal also deletes ignored files, which `status` does not
   show: run `git -C <worktree> ls-files --others --ignored --exclude-standard -- roadmaps .claude/specs`. This task's
   spec may go; any other listed file that is missing or different in the main checkout → stop and report it.
2. **Check nothing still runs from it.** List the processes whose working directory is inside the worktree and the
   containers that mount it; the session's own process and the shell that runs the check are already left out:

   ```bash
   command -v lsof >/dev/null || { echo "lsof not found: cannot check, keep the worktree"; exit 1; }
   WT=$(cd <worktree> && pwd -P) || exit 1
   own=" $$ "; p=$$
   while [ "${p:-1}" -gt 1 ]; do p=$(ps -o ppid= -p "$p" | tr -d ' '); own="$own$p "; done
   ( cd / && lsof -a -d cwd -Fpcn 2>/dev/null | awk -v wt="$WT" -v own="$own" '
     /^p/ { pid = substr($0, 2) }
     /^c/ { cmd = substr($0, 2) }
     /^n/ { dir = substr($0, 2)
            if ((dir == wt || index(dir, wt "/") == 1) && !index(own, " " pid " ")) print pid, cmd, dir }' )
   docker ps -q 2>/dev/null | xargs docker inspect --format '{{.Name}} {{range .Mounts}}{{.Source}} {{end}}' 2>/dev/null | grep -F "$WT" || true
   ```

   - **Empty** → go on.
   - **Something this session started** → stop only the owned service. Use `yarn test:e2e:down` for the kept environment of this worktree.
   - **Anything else** (another Claude session, the user's terminal, editor or server) → leave the worktree in place
     and report what is using it; `/cleanup-task` sweeps it later.
3. **Leave it first:** run the removal from the main checkout (`<main>`, the first entry of `git worktree list`)
   (a session rooted in the worktree keeps working from there).
4. **Remove:** `git -C <main> worktree remove <worktree>`, then, only if
   that succeeded, `git -C <main> branch -D <branch>` (safe: step 1 proved
   it is pushed) and `git -C <main> worktree prune`. The local
   `.claude/specs/<slug>.md` goes with the worktree. If the removal is refused, report the message and stop.
5. **Never** archive, close or delete the Claude session — only the directory goes.
6. A follow-up on the same PR reopens the branch with `/start-task` (it reuses `origin/<branch>`).

This applies to every worktree the task ran in: one `/start-task` created or one the app opened for the session.

---

## Final report

Print a concise summary to the user:

```
Task finished.

  Spec:         implemented (N/N ACs)
  Coverage:     <ok | bypassed (N files, reason)>
  Code review:  <N findings addressed, M accepted>
  Tests:        type-check ✓  lint ✓  unit ✓  e2e <✓|skipped>
  PR:           <url>
  Worktree:     <removed (path) | kept (path, reason)>
```

If any phase was skipped with user consent, mention it explicitly (especially the coverage gate).

---

## Error handling

- If a phase fails catastrophically (tool crash, network error, git conflict), stop and report the error to the user. Do **not** continue to the next phase.
- Never leave the working tree in a partially-staged state. If you must abort mid-phase, unstage any changes you added.
