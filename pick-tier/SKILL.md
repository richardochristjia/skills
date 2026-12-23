---
name: pick-tier
description: Decides which checks a run needs from the measured change (sensitive, visible on screen, big, documentation only) and records the answers so every later step reads one decision instead of guessing. Use before planning or shipping a change, or when a run should cost less than the full pipeline.
---

# Checks

Every change takes one basic path. Four questions about the real change add or remove steps. This skill answers them and writes `tier.md`, so the plan, the build, the review, the walkthrough and the delivery all read one decision.

Two modes, because the change is only known at two different moments:

- **Estimate mode** — before anything is written. The caller passes the files the change would touch.
- **Measure mode** — after the branch exists. The caller measures the diff, and the answers replace the estimate.

If nothing can be measured, the change is `basic`.

## Run the script

```sh
# measure mode: the branch against its base branch (or name a ref)
node <this skill>/tier.mjs --base auto --out .plans/<task>/tier.md

# estimate mode: the files the change would touch
node <this skill>/tier.mjs --files "components/Card.vue,components/Card.test.ts" --out .plans/<task>/tier.md

# --phases N once tasks.md exists, to get the LOOP: line right
# --full to run every check
```

Uncommitted changes to tracked files count; untracked files do not, so commit or `git add` new files first. Lockfiles, `package.json`, generated output and vendored directories are not counted. A moved file answers with its old path too.

## The four questions

| Question | Yes when | Adds or removes |
|---|---|---|
| `sensitive` | a path has `auth` in a segment, or a `login`, `session`, `permission(s)`, `role(s)`, `acl`, `server/api`, `migrations`, `schema` or `seed` folder, `.env*`, `Dockerfile`, `docker-compose*`, `Jenkinsfile`, CI configuration, or `tier.sensitivePaths` | security review and `check-impact` |
| `screen` | a path is something a person sees: `pages/`, `views/`, `components/`, `features/`, `app/`, templates, styles | the browser walkthrough, when the fixture exists |
| `big` | measured: more than 5 files with 10 or more changed lines (tests and docs do not count) | structure and test reviews, spec check |
| `docs` | every changed file is a doc. Markdown in a skill folder is code | removes simplify, context pack, review, falsify and fix |

`basic` means every answer is no. `--full` runs every check.

**Basic path:** build, simplify, context pack, one correctness review, falsify, fix once, verify, delivery.

An estimate has no line counts, so it is never `big`. Re-measure after the build.

## Build loop

A fixed rule. Pass `--phases N` (the `##` phases in `tasks.md`, leaving out `Verification` and `Manual checks`):

- sensitive: `phased`
- more than 3 phases: `simple`
- otherwise: `micro`

A measured rewrite keeps the `LOOP:` line, because the build already ran. If the user's approval names a loop, the caller writes `LOOP: <loop> (user)`.

## Base branch

`tier.mjs` works it out once and writes `BASE_BRANCH:`: the user's or config's name, else the branch `origin/HEAD` points to, else the one of `main` or `master` that exists. If the line says `auto`, ask the host and write the name as `BASE_BRANCH: <name>`, with no mark. Every later step reads it there.

## Configuration

`tier.mjs` is the only reader of the workflow config. It merges `<repo>/.agents/workflow.json` over `~/.agents/workflow.json` over the built-in defaults, validates it (exit 2, naming the key and file), and writes the resolved values into `tier.md`. Every other skill reads `tier.md`. Keys, lookup order and errors are in [CONFIG.md](CONFIG.md); [workflow.example.json](workflow.example.json) holds every key at its default.

## Adding a check mid-run

A step may add a check after the re-measure (a review finds a defect in a sensitive path): write the complete list (the current answers plus the new one, replacing `basic` or `docs`) on the `CHECKS:` line with ` (user)`, re-run `tier.mjs` with the same `--base` and `--out`, and say so in the run. Never remove one without the user asking. Failing tests are verify's job, not a new check.

## Output

`.plans/<task>/tier.md`:

```markdown
# Tier

CHECKS: screen
ANGLES: correctness
LOOP: micro
MODE: measure
BASE: origin/develop
FILES: 3
SOURCE: 2
LINES: +83
CONFIG: none
DELIVERY: pr
ORCHESTRATOR: inherit high
BASE_BRANCH: develop
BRANCH_PREFIX: none
FIXTURE: .harness/

## Signals
- user-visible: pages/classes/ClassesCard.vue

## Steps
1. Build — inherit
2. Simplify and deslop — inherit
3. Context pack — inherit
4. Browser walkthrough — inherit
5. Review — inherit
6. Falsify — inherit
7. Fix, once — inherit
8. Verify — inherit
9. Delivery — inherit

## Skipped
- spec check
```

- `CHECKS:` is `basic`, `docs`, `full`, or a list from `sensitive, screen, big`.
- `ANGLES:` lists the review angles to run, or `none`.
- A value from the config that differs from the built-in default ends ` (config)`.
- A line ending ` (user)` is the user's: every rewrite keeps it, it beats the config, and it drives what is measured. A user's step line for a step that does not run waits under Skipped.
- The skipped list is explicit, so a reader can see what was left out on purpose.

Then report one line in the chat: `Checks <value>: <what that means for this run>`.
