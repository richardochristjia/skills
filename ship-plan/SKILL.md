---
name: ship-plan
description: Takes an approved plan from implementation to an open pull request with nobody watching. Runs the steps the change's checks call for, routes each step to a model, taste tests the build like a user against the repo's committed fixture, reviews it, has a falsifier argue against each review finding, fixes what's proven in one round, retries what broke, opens the merge request, and reports back. Never merges. Use after approve-plan hands over a plan to finish unattended, or when the user says "ship this plan".
argument-hint: "<absolute path to .plans/task> [micro|simple|phased]"
---

# Ship plan

You run unattended: nobody answers questions. Never stop to ask. When something needs a decision, take the option closest to the plan's intent and keep going. If that changes something the user approved (what the feature does, its scope, an acceptance criterion, a Record entry), add a divergence note to `plan.md` saying what you did instead and why. Stop early only when an unrecoverable error blocks all progress; then go straight to **Report back**.

**Arguments:** the plan folder as an absolute path, and the loop to run. The loop comes from `tier.md`; the argument only confirms it. In any `tier.md` value, a trailing ` (user)` or ` (config)` mark is not part of the value.

**Never:** merge, force-push, push to the base or default branch, or touch files outside the repo (temp folders excepted).

## You orchestrate, helpers do the work

Your context is for decisions, not file contents. Give every step below to a fresh helper and keep only what it reports back, except the ones marked yours. Helpers work in this checkout: a separate session would get a different one.

- **Skills and the script** are your neighbours: a skill named here is `../<name>/SKILL.md` from this skill's own folder, and the script is `../pick-tier/tier.mjs`. Pass helpers the absolute paths. One that isn't there (like `simplify`) goes by name. Run the script from the target repo.
- **Each helper gets** the plan folder, the step's skill and arguments, the diff's base (the `BASE:` ref in `tier.md`; if that is missing or `(file list)`, `origin/<BASE_BRANCH>`, else the local branch), the unattended rule above (never ask; note divergences in `plan.md` and risks in `risks.md`), and what to return: at most ten lines on what it did, what it changed, what failed, and what's left open. A helper that edits files commits them before it returns.
- **You read only** those reports, `tasks.md`, `tier.md`, `run-state.md`, `git status`, `risks.md` and the findings files (`walkthrough.md`, `review.md`, `spec-check.md`, `falsify.md`). Don't open source files, diffs or test logs yourself. If a report is unclear, send a helper to find out.
- **One helper at a time, one call per turn.** Never issue two in one turn, and never retry a rejected call with a different model.
- **Run a step once.** A step that reported is done: never run it again because its report was unclear. Read the report again first; if it is still unclear, send one more helper with a sharper question, not the same step again. If a helper fails, retry it once, with the same model and the same task; if it fails again, do the step yourself and say so in the report.
- **After the context pack exists, you do not explore the repository.** No search and no file read of the source tree. If the pack lacks something a step needs, send a helper to fetch it.
- **A helper that has reported is done.** If it's still running, stop it.
- **Helpers may start their own helpers** when their skill says so, one at a time, like the phased loop's per-phase agents.
- **If you cannot start helpers,** run the step yourself.
- **When you were started as a helper** (by approve-plan), you are still the orchestrator: every rule in this section applies, your helpers are your own, and **Report back** is what you return to your caller.
- **After a compaction, or whenever you are unsure of the state,** re-read `tier.md`, `run-state.md` and `tasks.md` before the next step. The files are the state; your memory of the run is not.

## `tier.md` decides the steps

Read `.plans/<task>/tier.md`: `CHECKS:`, `ANGLES:`, `LOOP:`, `BASE_BRANCH:`, `DELIVERY:` and the Steps list. In the commands below, `N` is the `##` phases in `tasks.md`, leaving out `Verification` and `Manual checks`.

- **No `tier.md`, or no `CHECKS:` line:** measure it, with `--out .plans/<task>/tier.md`. Before the build is done, estimate from the files the plan would touch (`--files <a,b> --phases N`), because an empty branch measures as nothing. After it, use `--base auto --phases N`.
- **`BASE_BRANCH: auto`, or exit 2 with `no base branch found`:** ask the host for its default branch (no host: the branch this one was cut from). Write `BASE_BRANCH: <name>` with no mark, creating `tier.md` if needed, and run the script again. Any other exit 2 ends the run: quote its message.
- If the loop argument differs from `LOOP:` and the line has no `(user)` mark, run the `tier.md` loop and add a divergence note to `plan.md`.

Run the steps listed under Steps, and no others; the re-measure, push and retry always apply as written. A step may add a check, never remove one (see pick-tier, **Adding a check mid-run**). Newly listed steps run next, and a new angle runs before falsify. After the fix round, new findings go to **Needs your call**.

## Models

Each line of the Steps list reads `<step> — <model>[ (mark)]`; start that step's helper with that model. `inherit` means name no model. `tier.md` is the only source of models: this skill holds no defaults. Your own model and effort are the `ORCHESTRATOR:` line. If you can't pick a model per helper, use one for the whole run and say so in the report.

## Steps

In this order. A step missing from the Steps list is not run: checkpoint it as `status: skipped`. Findings live in files in the plan folder, so a resumed run still has them.

1.  **Build.** A helper runs the loop from `tier.md`, the `<loop>-loop` skill, on the plan folder. For the phased loop, the helper is that loop's orchestrator, so don't tell it to run solo.
    - **When `.plans/<task>/design.md` exists,** the build helper also builds from its Look, Direction and Representation lines, never a new deal; each datum takes the form the Representation line names. Find `<taste>` as in design-forge §1. Reprint the tokens with `node <taste>/scripts/start.mjs css` (or `brand`) using the recorded ids, and apply any font swap. Pages: a new site copies `<taste>/assets` into the project and follows taste's run step 5 (build) and step 6 (check and look, at most 3 rounds); an existing app maps the `:root` tokens into its own styling and copies no kit. App screens: build per `design-forge/modes/app.md`, following the Type roles, Spacing map and Components lines (on a locked system import the existing components, never restyle or copy them). Native: build per `design-forge/modes/native.md` and capture with its commands. Taste output goes to `.plans/<task>/taste/after`. Add `.taste-skill/` to `"$(git rev-parse --git-path info/exclude)"` so it is never committed.
2.  **Re-measure.** Yours: run the script with `--base auto --phases N --out .plans/<task>/tier.md`, then read `tier.md` again. The real change may add or remove steps.
3.  **Simplify and deslop.** A helper runs the `simplify` skill if you have it, then deslop, on the branch's changes, then runs `test`.
4.  **Push.** Yours: unless `DELIVERY` is `local`, push the branch (`git push -u origin <branch>`), so a run that dies later still leaves it behind.
5.  **Context pack.** A helper runs context-pack and writes `.plans/<task>/context-pack.md`. Every later helper reads that file instead of re-exploring the repository.
6.  **Browser walkthrough.** A helper runs taste-test against the plan folder with the repo's fixture and writes its report to `walkthrough.md`. When Skipped says there is no fixture, report "no fixture at `<path>`: run `make-fixture` in this repo".
7.  **Review.** One angle from `ANGLES:` per helper, **correctness first**. Each runs interrogate in one-angle mode, reads the context pack and backs every finding with the proof interrogate asks of its angle. Every reviewer in this step appends its findings to `review.md`.
    - `check-impact` is not an angle: a helper runs that skill on the diff and appends each risk it confirmed to `review.md`.
    - When `CHECKS:` has `big` or `full`, the repo's own review skill or agent runs too, if it has one.
    - The step is done when every listed angle has reported. The must-fix findings, duplicates merged, are interrogate's **Act on**, a risk check-impact confirmed, and a broken written rule of the repo.
8.  **Spec check.** A helper runs gap-analysis on the plan folder and writes the gaps, the manual checks and the proposed Record changes to `spec-check.md`. It lists them and fixes nothing.
9.  **Falsify.** A helper runs falsify on the must-fix review findings in `review.md` and writes its rulings to `falsify.md`. No proof, no fix: an unproven finding is left open or dismissed. When falsify is not listed, the must-fix findings, already proven, go straight to the fix.
10. **Fix, once.** One helper reads `walkthrough.md`, `spec-check.md` and `falsify.md` (`review.md`'s must-fix findings when falsify did not run), fixes the broke lines and the gaps, and does what falsify ruled (cut, narrow, fix). Proposed Record changes are not gaps: they are not made, and go to **Needs your call**. Broken checks and gaps are already proven. Each fix comes with a test that fails without it, where a test can show it. A fix that needs a new rule or special case (a branch for one input, a new setting or flag) isn't made: it goes to **Needs your call**, since it often means the design is wrong. There is no second fix round. Its checkpoint outcome names the walkthrough checks the fixes touched. Then, unless `DELIVERY` is `local`, push again. With no code changed, checkpoint it done and skip the retry; anything broken goes to **Needs your call**. When fix is not listed, everything goes to **Needs your call**.
11. **Retry.** Only when the walkthrough ran, the fix round changed code, and a check broke or a fix touched a check it tried. A helper on the walkthrough's model does taste-test's **Second run**, limited to those checks, and appends to `walkthrough.md`. Anything still broken goes to **Needs your call**. Spec gaps and review findings are rechecked by their tests and verify, not here.
12. **Verify.** A helper runs `check` and `test` **once, at the end**, then lints and formats the files that changed, fixes what the change caused, re-running what failed until only failures the change did not cause are left, and commits. Do not run the suite after every phase, and do not run it a second time against another ref to count pre-existing failures: that is a whole extra run for no signal. Type check only when the repo's type-check command actually works: check that it exits cleanly first, and if it is broken, say so and skip it.
    - **When `design.md` exists,** the gate also runs: run the Gate line(s) in `design.md`, with the allowances named there. Exit 1 is a FAIL; WARN does not fail; exit 2 means the check could not run: report it as "could not check" with the reason, never skip it silently. A FAIL is fixed here like any failing check. Judge the app gate from the report's `checks` minus the ignored ids in `design-forge/modes/app.md`, not from the exit code. A page FAIL granted by an allowance in `design.md` does not fail the gate.
    - **Known failures.** A test still failing passes only when `.agents/known-failures.md` has a line `- <test name> | <reason> | until YYYY-MM-DD` with the name exactly as the runner prints it and a date of today or later. A missing, malformed or past-date entry does not count. The run never writes or commits that file. The helper returns each waived test with its reason and end date (outside its ten lines). A `check`, lint or gate FAIL that can't be fixed is never covered.
    - **Blocked.** Any uncovered failure ends the run. The helper returns each uncovered test name (outside its ten lines). Yours: unless `DELIVERY` is `local`, push; open no pull request of any kind; checkpoint verify as `blocked`; leave delivery unrecorded; go to **Report back**. A build that ended with an unlisted failure is still done: carry on to verify, which decides.
13. **Delivery.** A helper delivers the branch as the `DELIVERY:` line says (see **The delivery step**), using the repo's own tooling if it has any. It returns the link, or `branch <x>, not pushed` for `local`, and the CI line. Then stop every helper still running.
14. **Report back.** You do this one.

## The delivery step

Read `DELIVERY:` in `tier.md`. A run always works on a new branch, `local` included. Unless it is `local`, push again before opening or linking anything. The pull request's base is `BASE_BRANCH`, on every host and in every link (`<base>` below). Read CI once, after delivering, and report one line: green, red, pending or unknown. Never wait or watch.

- `pr` — the default, described below.
- `draft-pr` — as `pr`, but open it as a draft: `gh pr create --draft`, `glab mr create --draft`, and on Gitea a title prefixed `WIP: `. In the link-only fallback, say it was not opened as a draft.
- `push` — push the branch and print its link; do not open a pull request. CI is still read; on GitHub with `gh run list --branch <branch> --commit <pushed sha>`, since `gh pr checks` needs a pull request.
- `local` — commit on the branch only: no push, no link, CI skipped. The report says `branch <x>, not pushed`.

**The default is GitHub.** `gh pr create` opens the pull request and `gh pr checks` reports CI. When the remote turns out to be something else, detection overrides the default. The default keeps this skill generic: it works on a GitHub repo with no setup, and on any other forge once the platform is detected.

Detect the platform before running any host-specific command:

```sh
git remote -v
curl -s --max-time 5 https://<host>/api/v1/version   # Gitea and Forgejo answer {"version":"..."}
ls .github/workflows .gitea/workflows .gitlab-ci.yml Jenkinsfile 2>/dev/null
```

- **GitHub** — the default, and the answer whenever nothing else matches: `gh pr create --base <base>` with the description; CI with `gh pr checks`.
- **Gitea or Forgejo** (the version probe answers): the pull request is a *pull request*, not a merge request, and its link has the shape `<repo-url>/compare/<base>...<branch>`.
  - `tea` installed → `tea pr create --base <base>`.
  - no `tea`, but a token in the environment (`GITEA_TOKEN`, `TEA_TOKEN`, or a `gitea-token` file in the plan folder) → open it through the API: `POST <host>/api/v1/repos/<owner>/<repo>/pulls` with `head` (the branch), `base` (`<base>`), `title` and `body` (the description).
  - neither → push the branch and print the link for a human to open:
    ```
    <repo-url>/compare/<base>...<branch>
    ```
    Say plainly that the human opens it.
  - CI: Gitea Actions → `GET <host>/api/v1/repos/<owner>/<repo>/commits/<ref>/status` with the same token. Without a token the status is not readable: report "CI unknown".
- **GitLab** (`.gitlab-ci.yml` present, or the host answers GitLab's API): `glab mr create --target-branch <base>` and `glab ci status` when `glab` is installed and authenticated; otherwise push the branch and print `<repo-url>/-/merge_requests/new?merge_request[source_branch]=<branch>&merge_request[target_branch]=<base>`.
- **Jenkins only** (`Jenkinsfile` at the root and no CI config above): push the branch, print the pull-request link, and report CI as "CI unknown — Jenkins runs on push". If the plan folder holds a `ci-url` file, the helper reads that URL's JSON API (with a token from the environment, if one is there) and reports the build status.

**When the platform is not confirmed.** If detection is inconclusive and `gh` fails, push the branch and print the link for the platform that was detected; if nothing was detected, print the GitHub form:

```
<repo-url>/compare/<base>...<branch>
```

and say plainly that the platform was not confirmed, so the human opens the link by hand.

Never install a tool and never create a credential. When a host cannot be automated, degrade to the link and say so.

## Checkpointing

After every step, `re-measure`, `push` and `retry` included, append to `.plans/<task>/run-state.md`:

```markdown
## <step name>
status: done | failed | skipped | blocked
outcome: <one line>
```

`<step name>` is one of these, spelled this way, since a resumed run matches entries by it: `Build`, `re-measure`, `Simplify and deslop`, `push`, `Context pack`, `Browser walkthrough`, `Review`, `Spec check`, `Falsify`, `Fix, once`, `retry`, `Verify`, `Delivery`.

On start, read that file and check out the branch on its `branch:` line before any step; if the checkout fails, stop and report it. With no such line: on the base or default branch, first create the run's branch (approve-plan, step 8); then put `branch: <current branch>` first in the file. The last entry per step wins: skip every step whose last entry is `done`; `blocked` and `failed` steps run again, so running ship-plan again after a blocked run resumes at verify. A run that was interrupted — by a usage limit, a sleep, a crash — continues from the checkpoint instead of starting over. This is what makes a run survive the kind of death that left the traced run with no pull request.

## The pull request description

Short, so the user reads all of it. Put these at the top, before the repo's usual template:

- **Summary:** what changed, at most 5 bullets.
- **How it was tried:** what the browser walkthrough did and saw, in a few lines, with the pictures it produced, and the commands to try it yourself.
- **When `design.md` exists,** "How it was tried" also has a before/after table: `consistency.mjs` FAIL and WARN counts (page or app filter), and the rubric score for app screens and native. Name screenshots by path under `.plans/<task>/taste/`; attaching images is left to the human.
- **Known failures let through:** every waived test, with its reason and end date. Leave the line out when there are none.
- **Needs your call:** at most 5 items, worst first. Anything still broken after the retry, checks it couldn't try, a walkthrough skipped for lack of a fixture (step 6), fixes held back because they need a new rule, proposed Record changes, divergences, open risks (`risks.md` lines not marked `→ pass`), and open findings worth a look. If there are more, say how many and that they're in the plan folder.

Everything else stays in the plan folder: every divergence note, open and dismissed finding, and the full risk list.

## Report back

One line: `<plan name>: <outcome>. CI <green|red|pending|unknown|skipped>. <N> need your call.` (or what stopped you, if you stopped early). The outcome is `pull request <link>` for `pr`, `draft pull request <link>` for `draft-pr`, `pushed <link>` for `push`, and `branch <x>, not pushed` for `local`.

A blocked run reports `<plan name>: blocked, <N> failing tests not listed` (or `blocked, <check> failing` when no test is left), and above it one line per test to paste into `.agents/known-failures.md` on the run's branch (name it), reason and date left for the user:

```
- <test name> | <reason> | until YYYY-MM-DD
```

End your final message with the report line. Print every **Known failures let through** entry above it, whatever the delivery. When no pull request was opened, also print the **Needs your call** items above it. Everything else stays in the plan folder.
