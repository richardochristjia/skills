---
name: approve-plan
description: Turns an approved plan into a spec (.plans/{task}/plan.md) and a task list (tasks.md), with a short spec by default and a full one for sensitive work or more than 3 phases, then picks the task loop, model and effort and starts an unattended run with ship-plan in this checkout, which ends in the configured delivery (a pull request by default). Use right after the user approves a plan from forge or a fix plan from diagnose-bug, or says "approve", "ship it" or "go".
---

<instructions>

The user has approved the plan discussed previously. Your task is to size the work, create the specification, create the implementation task list, and start the run. After that, the user's part is done: the run ends in the configured delivery, a pull request by default.

## Instructions

0.  **Size the work first.** Settings come from the workflow config (`pick-tier/CONFIG.md`); only `tier.mjs` reads it, and everything below reads the resolved values from `tier.md`, without the ` (user)` or ` (config)` mark. Run the **pick-tier** skill in estimate mode on the files the approved plan would touch (`--files`), and write `.plans/<task>/tier.md`. Add `--full` only when the user asks for every check. Write a **full spec** when the change is sensitive (`sensitive` in `CHECKS:`; under `full`, a `sensitive:` signal other than `none`), the approved plan has more than 3 phases, or the user asks for every check or a full plan; otherwise a **short spec**.
    - **Choices named in the approval** go into `tier.md` now, marked ` (user)`, so the re-run in step 5 keeps them:
      - A model or effort for the run: `ORCHESTRATOR: <model> <effort> (user)`, both values, taking a missing one from the current line.
      - A model for one step: its line as `<label> — <model> (user)` with the label `tier.mjs` prints, e.g. `1. Build — fast-model (user)` under `## Steps`, or `- Spec check — fast-model (user)` under `## Skipped` for a step not listed. A model named without a step sets the orchestrator only.
      - A loop, delivery mode, base branch, branch prefix or fixture: its `LOOP:`, `DELIVERY:`, `BASE_BRANCH:`, `BRANCH_PREFIX:` or `FIXTURE:` line. "Don't push" is `DELIVERY: local (user)`.

1.  **Synthesize History:** Review the Socratic dialogue and the approved plan. Extract all technical decisions, code references, and algorithms discussed.
2.  **Generate Specification:** Write the spec to `.plans/<task>/plan.md` (where `<task>` is a slugified version of the task name). The specification is the "spec" — the authoritative reference for what to implement.
    - **A fix plan from diagnose-bug:** write the spec and task list into its notes folder, `.plans/<bug>/`, next to `diagnosis.md`, the repro and `fix.patch`. The fix starts from `fix.patch`. The repro becomes a test in the repo where one fits; otherwise rerunning it is an acceptance criterion.
    - **A plan from design-forge** (it has a `## Design` section): use the plan folder that section names instead of a new slug. Write the section verbatim to `.plans/<task>/design.md`. Leave `.plans/<task>/taste/` as it is.
    - **Depth:** a short spec follows **The short spec** below; a full spec carries the **Mandatory Elements**.
3.  **Review Specification:** Re-read the generated spec end-to-end. Verify that every phase from the approved plan is covered, that the sections the spec's depth requires are present, and that a fresh agent could implement the feature using only this document. Fix any gaps, inconsistencies, or ambiguities you find.
4.  **Create Task List:** Write `.plans/<task>/tasks.md` with every task from the approved plan, in phase order — one `##` header per phase, one `- [ ]` line per task:

    ```markdown
    ## Research
    - [ ] Map the existing call sites

    ## Build
    - [ ] Add the parser
    ```

    Use the same phases that appear in the spec. The task-loop skills read and tick this file; it is the progress tracker, the spec is not. **Append a final phase called "Verification"** with each acceptance criterion from the approved plan as a separate task in that phase. This ensures the agent verifies all acceptance criteria before declaring the task complete.
    - **Manual criteria stay out of the automated list.** A criterion that can only be checked against a real backend, a real account or a real device is written in the spec as `manual: <criterion>` — with what a human must do to check it. Put those in a separate **Manual checks** section of `tasks.md`, not in the Verification phase. The automated run must not spend turns trying to check them.
    - **Design plans:** when `design.md` exists, native flow-walk steps, and captures marked manual in `design.md`, go to **Manual checks**.
    - The "Verification" phase must include "Record Updates" at the end iff the approved plan contains a "Record Updates" section. The task description must encode this two-part logic: (1) review the complete implementation; (2a) if the implementation matches the planned Record Updates, write those exact entries into `.agents/RECORD.md`; (2b) if the implementation **diverged** from the planned entries, **do not write a wrong entry** — instead surface the divergence in your final implementation summary so the user can resolve it.
5.  **Pick the loop by rule.** Once `tasks.md` exists, count its `##` phases, leaving out `Verification` and `Manual checks`, and re-run `node <pick-tier>/tier.mjs` with the same `--files` (and `--full`, if you passed it) plus `--phases N` and `--out .plans/<task>/tier.md`. The loop is the `LOOP:` line: sensitive is `phased`, more than 3 phases is `simple`, else `micro`, unless the config or the user names one. Nothing else may set a loop the rule didn't pick. Give the `LOOP:` line as the reason.
6.  **Give the model and effort,** with a one-line reason. The orchestrator runs as the `ORCHESTRATOR:` line of `tier.md` says (`inherit` means the model you are on); its helpers run on the models in the `## Steps` list.
7.  **The browser walkthrough needs a fixture.** The walkthrough runs against the repo's committed fixture, the `FIXTURE:` path in `tier.md` (default `.harness/`) — a fake backend the repo ships, which never contacts a real backend. When `tier.md` lists under Skipped that there is no fixture, the walkthrough is reported as "no fixture at `<path>` — run `make-fixture` in this repo". Never write a recipe, and never point the app at a real backend.
8.  **Start the run.** Don't wait for another OK: the plan's approval covers it.
    - If `BASE_BRANCH:` is `auto`, ask the host for its default branch (no host: the current branch) and write `BASE_BRANCH: <name>`, with no mark. Fetch, then create a branch in this checkout, named `BRANCH_PREFIX:` (when not `none`) followed by the task slug, from `origin/<BASE_BRANCH>`, or from the local branch when it already contains the remote one or there is no remote.
    - Then start **one helper**, in the background, in this checkout, on the model and effort of the `ORCHESTRATOR:` line of `tier.md` (`inherit` means the model you are on). Its prompt says: run the `ship-plan` skill with arguments `<absolute path to .plans/<task>> <loop>`, where `<loop>` is the `LOOP:` line of `tier.md` (`micro`, `simple` or `phased`, without the `(user)` mark); you are the run's orchestrator; you run unattended and never ask; everything you need is in the plan folder; return ship-plan's final report.
    - The prompt carries **paths, not content**: never the dialogue, the plan text or a summary of either. The helper starts fresh and reads the plan folder.
    - If you cannot start a helper, run the `ship-plan` skill with arguments `<absolute path to .plans/<task>> <loop>` inline, in this conversation, as before.
    - When the helper reports, relay its report to the user unchanged. If the helper fails or is killed, say so and name how to resume: run the `ship-plan` skill with arguments `<absolute path to .plans/<task>> <loop>`; `run-state.md` makes it safe to run again.
    - The run happens on that branch, unattended. It never commits to the default branch, never merges, and never touches files outside the repo.
9.  **Report** in three lines: the `CHECKS:` line, what it means and the spec depth; where the spec and task list are; the loop (from `LOOP:` in `tier.md`), model and effort, each with its reason; and that the run continues in a background helper, unattended, with progress in `.plans/<task>/run-state.md` while the chat stays free, and ends as `DELIVERY:` says. Say "pull request" only when `DELIVERY:` is `pr` or `draft-pr`; for `push` say the branch is pushed, for `local` say it stays on a local branch, not pushed.

## The short spec

At most 120 lines, with these sections, in this order:

1. **Problem** — one paragraph: what is wrong or missing today.
2. **Solution** — the approach, in bullets.
3. **Files** — the files to create or change, full paths, one line each on what changes in them.
4. **Phases** — the approved plan's phases in order, each with what it covers.
5. **Acceptance criteria** — numbered, each checkable, with the check named. A criterion that needs a real backend, a real account or a real device is written as `manual: <criterion>` with the human steps.
6. **Risks** — the ways this can go wrong, and what happens then.
7. **Test plan** — which test file covers what, and the command that runs them.
8. **Record Updates** — only when the approved plan has that section: copy it verbatim.

Nothing else. Cut it to fit, but never the Record Updates entries.

## Mandatory Elements (full spec)

The specification must be a **standalone technical document**. A fresh agent with no prior memory must be able to implement the feature using only this document. It MUST include the following sections explicitly:

1.  **Dialectical Outcomes (Why):** Reasoning for key decisions based on the Socratic dialogue. Document trade-offs and alternatives rejected.
2.  **Relevant Files (Where):** A list of specific files to be created or modified, with full paths.
3.  **Key Code Context (What):** Snippets of existing code that the implementation depends on or must modify (e.g., struct definitions, function signatures). Do not just reference them; include the code blocks.
4.  **Implementation Algorithm (How):** The explicit logic for implementation. Detail state machines, logic flows, or data transformations.
5.  **Anti-Goals (Out of Scope):** Explicitly list what is _not_ being implemented to prevent scope creep.
6.  **Edge Cases & Gotchas:** Highlight technical pitfalls or tricky logic discovered during the dialogue.
7.  **Navigation Anchors:** Identify specific functions or modules that serve as primary entry points for the changes.
8.  **Dependency Mappings:** List new external libraries or internal module dependencies required.
9.  **Test Strategies:** Specific guidance on _how_ to verify each phase (e.g., "Update unit test X", "Add test for edge case Y").

## Structure

- The document **must** begin with the "Problem" and "Solution" from the approved plan.
- The document **must** include the "Acceptance Criteria" from the approved plan, with the manual ones marked `manual:`.
- The document **must** include the "Phases" from the approved plan, expanded with implementation specifics describing what each phase covers. Do not use checkboxes for status tracking — the task list handles that.
- The document **must** have dedicated headers for all Mandatory Elements listed above (full spec only).
- When the approved plan has a `Shape:` paragraph, a full spec copies it under Solution. Without one, never invent it.

</instructions>
