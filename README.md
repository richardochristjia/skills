# Skills

Agent skills for an unattended coding workflow: plan a change with the
agent, approve it, and let the run build, review, verify and ship it to a pull
request.

## Install

```sh
npx skills add richardochristjia/skills -g --list      # see the skills, install nothing
npx skills add richardochristjia/skills -g -s '*' -y   # install every skill globally
npx skills update -g                                   # pull the latest later
```

## How a change flows

1. **forge** plans the change with you and presents a short plan.
2. **approve-plan** turns the approved plan into a spec and a task list, and starts the run in a fresh helper.
3. **ship-plan** runs the pipeline unattended in that helper, on a branch, and the chat gets the final report with the pull request link.

For UI design work (new screens, redesigns, flows, design-system cleanup, native apps), start with **design-forge** in place of forge for UI work, following forge's rules. It plans with the same steps and adds a design section that approve-plan and ship-plan carry through. To find why users fail at a flow, run **ux-analysis** first: it is read-only and ends in a fix plan that design-forge or forge takes to approval. To clean up one existing page that only looks AI-made, with no new screens, run **polish-ui**: it fixes the page in place, one pass and one commit at a time.

Every step runs on the model your session already uses. Change that in the
config, or name a model for a step when you approve and that step uses it. A run
writes a checkpoint after every step, so an interrupted run resumes instead of
starting over. Nothing beside the harness you are already in is needed: no
terminal multiplexer, no separate session. design-forge also needs the latest taste (design-taste-frontend), Node 22+
and Chrome.

## Configuration

Lasting defaults (models, delivery mode, when a change counts as big, loop, skipped steps,
branch naming, fixture path) live in `<repo>/.agents/workflow.json` or
`~/.agents/workflow.json`. See [pick-tier/CONFIG.md](pick-tier/CONFIG.md) and
[pick-tier/workflow.example.json](pick-tier/workflow.example.json).

## Steps

Every change takes one path: build, measure, tidy, push the branch, context
pack, one correctness review, falsify, fix once, verify, then deliver (a pull
request with its CI status by default). With `local` delivery nothing is pushed.

After the build, **pick-tier** asks four questions about the measured change:

| Question | When yes |
|---|---|
| Sensitive (login, permissions, server API, database, CI)? | adds a security review and check-impact |
| Changes the screen, and the repo has a fixture? | tries the app before the review, then retries what broke or what a fix touched |
| Big (more than 5 files with 10 or more changed lines, not counting tests and docs)? | adds structure and test reviews and a spec check |
| Docs only? Markdown in a skill folder and `requirements.txt` count as code | skips tidy, context pack, review, falsify and fix |

A failing test blocks the pull request unless `.agents/known-failures.md` lists
it with a reason and an end date.

### Build loops

`LOOP:` in `tier.md` is set by rule, not judgement.

| Loop | Picked when | Checks and tests | Commits | Before each phase |
|---|---|---|---|---|
| micro | no sensitive path, 3 phases or fewer | `check` and `test` once, at the end | one Conventional Commit | nothing |
| simple | no sensitive path, more than 3 phases | `check` often, `test` per phase | one Conventional Commit per phase | nothing |
| phased | a sensitive path | full `check` and `test` per phase | one Conventional Commit per phase | a short code check of the plan against the code |

**micro** is for small, low-risk changes where speed matters more than checkpoints. It edits every phase first, then runs `check` and `test` once and makes one commit.
Example: fix a typo in an error message, or add a field to one form plus its test.

**simple** is for everyday multi-phase work. It uses `check` errors to steer the edits, runs tests and makes a commit per phase, so a broken phase rolls back alone.
Example: rename a helper across 8 files, then update its callers and docs, in 4 or more phases.

**phased** is for sensitive work. Before each phase it checks the plan against the code, and after each phase it runs the full tests.
Example: change how the auth middleware checks tokens (a sensitive path), or run a database migration.

## Skills

```
forge/           plans a change with you before any code is written
design-forge/    plans UI design work with you, with visual directions and a responsive gate
polish-ui/       unslops one existing web page in place, one pass and one commit at a time
ux-analysis/     finds real usability problems in a running UI, proven and anchored, read-only
approve-plan/    writes the spec and task list, then starts the run
ship-plan/       the pipeline: build to pull request, unattended
pick-tier/       decides which checks a run needs from the measured change
micro-loop/      task loop for 3 phases or fewer, no sensitive path (picked by rule)
simple-loop/     task loop for more than 3 phases, no sensitive path
phased-loop/     task loop for sensitive changes
context-pack/    one digest of the change, so reviewers don't re-read the repo
interrogate/     review from up to four angles, as the measured change asks
check-impact/    finds what a change could break outside the diff
falsify/         argues against review findings before they are fixed
deslop/          removes AI-generated slop from a branch's code
gap-analysis/    checks an implementation against its acceptance criteria
taste-test/      tries the build like a user, against a committed fixture
make-fixture/   writes the committed browser fixture for a repo, for a person to review
diagnose-bug/    finds and proves the cause of a bug, then hands over a fix plan
unslop/          cuts AI tells from writing
wait-what/       restates the last message in plain language
correct/         fixes mistakes made twice or more with a design change or a check, only when you ask
test-skill/      compares the old and new version of a skill on one task, only when you ask
```
