---
name: test-skill
description: Compares the old and new version of a skill on the same task, two runs each, against pass checks written beforehand, and answers keep, trim or drop. Runs only when the user asks for it.
---

# Test a skill

A skill edit that reads well may change nothing. Run both versions and judge what they did, not how they read.

## Input

- **The skill,** with its **old** and **new** version. A version is the whole skill folder, references included.
- **The task:** something the skill is meant to do, the same for every run.

## Cost

Four runs, one helper each; a repeated run adds one. A skill that starts helpers of its own needs each run to be able to start them: run those as four separate sessions, plus their helpers. Say the cost before starting.

## Set up

1. **Write the pass checks first,** each one answered yes or no from what a run produced. Keep them and any answer key outside the run folders.
2. **Make four temp folders,** two per version, each with the task's files and its own copy of its version. Remove every git remote, or point it at a local bare repo, so a skill that ships cannot push or open a pull request. Give folders and files ordinary names. Nothing a run can see says "test", "eval", "candidate", "old" or "new".
3. **Write one prompt** a user would type, pointing at the copy in that folder. It says nothing about the comparison or the checks. If the skill or its helpers can run on a choice of models, name the same one in all four.

## Run

One run at a time. After each, read its transcript and confirm it opened its own version: an installed copy of the same skill can be loaded in its place. A run that read anything else does not count, so repeat it once in a fresh folder. If the repeat reads the wrong copy too, stop and report inconclusive.

## Decide

Score every run against the checks. Use one blind judge only for a check the output alone cannot settle: a helper that sees the check and the outputs, not which version made them.

Take the first verdict that fits:

| Verdict | When |
|---|---|
| inconclusive | a repeated run still read the wrong version, the two runs of one version disagree, or every check passes in all four (the task cannot tell the versions apart) |
| keep | the new version passes more checks and loses none |
| trim | it gains some and loses some: keep only the text behind the gains |
| drop | it gains none |

Report the verdict, each check's result for all four runs, and what differed between the versions beyond the change you meant to test.
