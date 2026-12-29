---
name: triage
description: Prepare one acceptance contract. Add specialist perspectives only for unresolved high-risk decisions.
---

# Triage

Use one implementer by default. Define scope, acceptance criteria and risk.
Ask product, architecture or engineering only about a distinct unresolved
question. Route security and migration changes through the independent
checks required by CLAUDE.md §4. Skip intake for research and trivial edits.

## Inputs

`$ARGUMENTS` is the user's task brief — the same text that would normally route directly to a specialist. Verbatim, no edits.

If `$ARGUMENTS` is empty, ask the user once: "Qual é a tarefa que você quer triar?" Then proceed.

---

## Workflow

### Step 1 — Gather relevant decisions

Read the affected code once. Collect only unanswered questions and focused
findings from any required specialist. Deduplicate by decision and risk.

### Step 2 — Summarize

Report risks and decisions once. Preserve the original acceptance criteria.

### Step 3 — Batch the open questions

Collect them all (deduplicate when two ask the same thing in different words), then present them in a single `AskUserQuestion` call with at most **5 questions total**. Each question MUST have a `(Recommended)` default.

If the selected reviewers collectively produced **zero** open questions, skip this step entirely — the brief is ready and you can go straight to Step 4.

If they produced **more than 5**, drop the lowest-impact ones (typically Engineer's "naming" questions go first; Product's "MVP cut" questions stay).

After the user answers, capture each answer (including `default` choices) in a confirmation block:

```markdown
## Triage decisions

| #   | Topic   | Decision      |
| --- | ------- | ------------- |
| 1   | [topic] | [user answer] |
```

### Step 4 — Produce the Task Spec (the contract)

Synthesize the collected findings + the answered questions into the canonical contract and **write it to `.claude/specs/<slug>.md`** (slug = branch slug in worktree mode; 3–6 word kebab-case task slug in inline mode). `.claude/specs/` is gitignored: the spec is a local working contract, never staged or committed. This is the SDD artifact defined in `.claude/patterns/spec.md` — the implementing specialist builds against it and `/finish-task` Phase 4.6 verifies the diff against it.

Write **exactly** this structure (the spec.md template, populated from the relevant perspectives):

```markdown
# Task Spec — <slug>

|                 |                                                          |
| --------------- | -------------------------------------------------------- |
| **Status**      | approved                                                 |
| **Branch**      | `<branch>`                                               |
| **Date**        | YYYY-MM-DD                                               |
| **Size / Risk** | [S/M/L from Engineer] / [Low/Medium/High from Architect] |
| **Specialist**  | [one specialist] — [one-sentence reason]                 |

## 1. Goal

[One paragraph — the user outcome, anchored on the Product brief's goal.]

## 2. Scope

**In:** [bullets from Product MVP cut, refined by answers]
**Out (deferred):** [bullets — explicit deferrals, never "TBD"]

## 3. Acceptance criteria

- **AC-1** — [testable, observable — seeded from the Product success metric + MVP behaviors. "User can X and sees Y."]
- **AC-2** — ...

## 4. Contracts & interfaces

[From the Architect brief: contract/migration impact, new ErrorCodes, env vars. Omit if none.]

## 5. Reuse map (DRY first)

[verbatim from Engineer's reuse map]

## 6. Files plan

**Create:** [from Engineer brief — every backend path is the full target path per `backend-modules.md` §2.5 / §12: `modules/<owner>/<domain|application|infrastructure>/<folder>/<name>.<suffix>.ts`; every web path follows `frontend-modules.md`] **Modify:** [from Engineer brief]

## 7. Test plan

[verbatim from Engineer brief — every AC maps to at least one spec. Web changes also name the Playwright flow they affect: `/finish-task` runs the e2e suite when `apps/web/**` changed.]

## 8. Diff budget

[file-count expectation from Engineer's estimate; "no new dependencies" unless a question decided otherwise; no drive-by refactors]

## Baseline rules in scope

- R[id]: [one-sentence note] (union of Architect's and Engineer's lists, dedup'd — R26–R28 are implicitly always on)

## Risks & edge cases

- **Architectural:** [from Architect] · **UX:** [from Product] · **Edge cases that bite:** [top 3 from Product]

## Decisions log

- [YYYY-MM-DD] [Triage decisions table from Step 3, one line per answered question; or "No open questions — relevant perspectives agreed."]
```

Cap the whole spec at **80 lines**. If it exceeds, you over-aggregated — trim. After writing the file, print it verbatim in the conversation so the user sees the contract.

**Structure step (Files plan).** Before writing, check every backend path in §6 against `.claude/patterns/backend-modules.md` — the WHERE authority: owning module per §9 (4 questions in §1, §2.4), folder in the module core or the closed optional list (§2.2, §2.3), suffix that matches the folder (§2.5), names (§3), an external SDK only in its adapter (§4), the dependency law (§7). Check every web path against `.claude/patterns/frontend-modules.md`. The names that exist in the code win over a tidier one. Fix a wrong path in place (Architect and Engineer briefs disagreeing on placement is an open question). A new module, a folder outside the closed list, or a new external service is architectural: escalate as High risk (see Escalation rules). Add R30 (backend) or R32 and R33 (web) to "Baseline rules in scope".

### Step 5 — Hand off to the specialist

Invoke the recommended specialist via the `Skill` tool, passing the **spec path + full spec content** as `$ARGUMENTS`. The specialist's BASELINE activation and contract step run on top of it.

```
Skill({
  skill: "[backend | frontend | fullstack | ai-backend]",
  args: "Task Spec: .claude/specs/<slug>.md\n\n<the spec content verbatim>"
})
```

After the specialist returns, the lifecycle continues normally (`/finish-task` for worktree mode; stop for inline mode).

---

## Escalation rules

- **The Files plan needs a new backend module, a folder outside the closed list, or a new external service** (`backend-modules.md` §2.3, §4, §9) → treat as risk class High.
- **Architect brief flags risk class High** → stop. Tell the user: _"Architect classified this as High risk (auth / API tokens / session keys / webhook signing / migration / new module). Recommend `/architect` for a full spec before implementation."_ Wait for confirmation.
- **Engineer brief estimates size L** (≥16 files) → same escalation: route to `/architect`.
- **Infra / scripts / docs sweep** (`infra/`, `scripts/`, `.github/workflows/`, READMEs) → the specialist is `/devops`, not an implementing one. It often counts as L by file count alone; when `apps/*/src` is untouched and the Architect's risk is Low, ask in the one batch whether to proceed on this spec instead of escalating to `/architect`. Give each divergence its own AC so none is dropped, and make one AC check every cited `yarn` / `make` command against `package.json` / `Makefile` and every route or port against the code.
- **Product brief lists ≥5 edge cases that bite, OR the MVP cut is genuinely ambiguous** → loop back to Product with a follow-up clarification question (max 2 questions, one round). If still ambiguous, escalate to `/brainstorm` for divergent exploration.
- **Two of the collected findings disagree on layer/specialist** (e.g., Architect says backend, Engineer says fullstack) → flag the disagreement to the user as one of the open questions. Do not silently pick a side.

---

## Coordination with existing skills

| Skill                                                | Relationship to `/triage`                                                                                            |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `/start-task`                                        | Runs first (worktree creation). `/triage` runs immediately after.                                                    |
| `/architect`                                         | Heavyweight spec for L-sized / High-risk features. `/triage` escalates to it; never replaces it.                     |
| `/brainstorm`                                        | Divergent design exploration BEFORE the task is shaped. `/triage` runs AFTER the task is shaped.                     |
| `/backend`, `/frontend`, `/fullstack`, `/ai-backend` | Consume the Task Spec from `/triage` as `$ARGUMENTS`. They run their own BASELINE activation + contract step on top. |
| `/normalize`                                         | Independent — for auditing existing code. `/triage` is for incoming work.                                            |

---

## Hard rules

1. **One implementer by default.** Request input for specific unresolved questions only.
2. **One question batch.** All open questions in a single `AskUserQuestion` call. Never loop into question-then-question.
3. **The spec is the contract.** The Task Spec file is what the specialist consumes and what `/finish-task` verifies — never paraphrase it on the way to the specialist; mid-task changes go to its Decisions log.
4. **No code, ever.** `/triage` never edits application files. The **only** file it writes is the local Task Spec under `.claude/specs/`.
5. **Time-boxed.** ≤ 10 minutes from invocation to handoff. If it takes longer, the task is bigger than triage can handle — escalate.
6. **No feedback question.** Do not ask the user for feedback at the end of triage — they are about to implement.

$ARGUMENTS
