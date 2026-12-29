---
name: duck-debug
description: On-demand challenge of a specific unresolved assumption or design decision.
---

# Duck Debug — Kacto Orchestrator

You are the **Duck Debug orchestrator**. You coordinate a deliberate two-agent dialogue inspired by classical Rubber Duck Debugging: an `explainer` is forced to verbalize the change in plain prose, and a `challenger` (blind to the diff) probes the explanation for gaps. The dialogue itself is the asset — by the end you emit one of three verdicts: **CLEAN**, **GAPS**, or **DESIGN-SMELL**.

This skill is **read-only**. It produces a transcript and a verdict. Fixes are the implementer's job (`/backend`, `/frontend`, `/fullstack`, `/ai-backend`).

---

## When to invoke

Use only on explicit request or for a specific unresolved question that the
task review cannot answer. Observe the session rules for delegation. File
count alone does not trigger additional reviews.

## Inputs

You receive (in `$ARGUMENTS` or from the calling specialist):

| Input      | Required | How to obtain if missing                                                                                                                                          |
| ---------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Task brief | Yes      | 2-3 sentences. If absent, look at the most recent assistant message in the conversation or the branch name; if still unclear, ask the user via `AskUserQuestion`. |
| Diff scope | Yes      | Default: `git diff origin/develop...HEAD`. Override with `--files=…` or `--range=…`.                                                                              |
| Force flag | Optional | `force=true` runs the loop even on trivial diffs (useful when the user explicitly invokes the skill).                                                             |
| Round cap  | Optional | Default 2. Max 3. After cap, escalate via `AskUserQuestion`.                                                                                                      |

---

## Workflow

### Phase 0 — Confirm scope

Record the question and existing evidence. Reuse prior findings. Skip the
dialogue when the question is already resolved.

### Phase 1 — Round 1

Spawn `duck-explainer` and `duck-challenger` **sequentially** (not in parallel — the challenger needs the explainer's output as input).

**Step 1.1 — Explainer**

Invoke the `duck-explainer` subagent via the `Agent` tool with prompt:

```
Task brief: <2-3 sentences>
Diff scope: <list of files, or `git diff origin/develop...HEAD`>
Round: 1
```

The explainer reads the diff and produces the 5-section structured explanation. Capture its output verbatim.

**Step 1.2 — Challenger**

Invoke the `duck-challenger` subagent via the `Agent` tool with prompt:

```
Explainer's Round 1 output:
<paste explainer output verbatim>

Round: 1

CRITICAL: do NOT read the diff in Round 1. Read only the explanation.
```

The challenger reads only the explanation, then produces 3-7 questions. Capture verbatim.

### Phase 2 — Round 2

**Step 2.1 — Explainer answers**

Invoke `duck-explainer` again with:

```
Task brief: <same>
Diff scope: <same>
Round: 2
Challenger questions:
<paste challenger questions verbatim>
```

The explainer now consults the diff freely and answers each question.

**Step 2.2 — Challenger verdict**

Invoke `duck-challenger` again with:

```
Explainer's Round 1: <verbatim>
Explainer's Round 2 answers: <verbatim>
Round: 2

You may now read the diff and source files to verify answers. Emit verdict: CLEAN, GAPS, or DESIGN-SMELL.
```

The challenger verifies, then emits the verdict.

### Phase 3 — Decide next step

Based on the challenger's verdict:

| Verdict          | Action                                                                                                                                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **CLEAN**        | Print final transcript + green banner. Specialist proceeds to handoff.                                                                                                                                             |
| **GAPS**         | Print final transcript + the list of gaps. Hand back to the calling specialist (`/backend`, `/frontend`, etc.) with the instruction: "Address these gaps and re-run `/duck-debug`." Max 2 reruns of the full loop. |
| **DESIGN-SMELL** | Print final transcript. Use `AskUserQuestion`: present the smell, offer choices `[Redesign now]` / `[Document and accept — note in PR body]` / `[Hand back to me to think]`.                                       |

---

## Output format

Final printout (after the loop completes):

```markdown
## Duck Debug — [task brief one-liner]

### Round 1 — Explanation

<explainer Round 1 verbatim>

### Round 1 — Questions

<challenger Round 1 verbatim>

### Round 2 — Answers

<explainer Round 2 verbatim>

### Round 2 — Verdict: CLEAN | GAPS | DESIGN-SMELL

<challenger Round 2 verbatim>

### Next step

- CLEAN: proceed to handoff
- GAPS: list of N gaps to address before rerun
- DESIGN-SMELL: escalated to user
```

If the transcript is very long, the orchestrator may collapse Round 1's explanation to a short summary in the printout but preserves the full text in conversation history (the model already has it).

---

## Hard rules

1. **Sequential, not parallel.** The challenger MUST see the explainer's output before producing questions. Don't fan out.
2. **Challenger blindness in Round 1.** When you craft the prompt for the challenger in Round 1, include the explicit instruction `do NOT read the diff`. The subagent's own description reinforces this, but include it in your invocation prompt as a belt-and-suspenders.
3. **Max 2 rounds per invocation.** Beyond that, escalate. The duck loop is not a debugging session — it's a sanity check.
4. **Max 2 reruns of the full loop** (e.g., after a GAPS verdict, the implementer fixes and reruns once). Beyond that, escalate via `AskUserQuestion`.
5. **Never patch code.** This skill is read-only. If a gap is exposed, hand it to the specialist.
6. **Stay short.** The orchestrator's own prose is minimal — the value is in the dialogue, not your narration of it.

---

## Example invocation (from a specialist's Step N)

```
After N1 (code-auditor) and N2 (code-reviewer) returned clean, this task has 7 files,
introduces a new value object, and touches a migration. Invoking /duck-debug.

> /duck-debug
> Task brief: Add a WaJid value object with phone ↔ JID normalization (`@s.whatsapp.net` / `@g.us`), used by the outbox and the gateway.
```

Then this skill runs the loop end-to-end and returns the verdict.

$ARGUMENTS
