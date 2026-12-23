# Workflow config

Lasting defaults for the workflow, in plain JSON (no comments). Only
`pick-tier/tier.mjs` reads the files; it writes the resolved values into
`.plans/<task>/tier.md`, and every other skill reads that.
[workflow.example.json](workflow.example.json) holds every key at its default.

## Lookup order

Highest first:

1. Words at approval: `(user)` lines in `tier.md` and `--full`.
2. `<repo>/.agents/workflow.json` (repo = `git rev-parse --show-toplevel` of the working directory, else the working directory).
3. `~/.agents/workflow.json`.
4. Built-in defaults.

Objects merge key by key; arrays and scalars replace. `tier.md` shows a value
that differs from its built-in default with ` (config)`; a value equal to the
default gets no mark, and a `(user)` line beats `(config)`. The `CONFIG:` line
lists the files read, or `none`.

## Keys

`tier.mjs` applies every key. Each section below lists who reads the result from `tier.md`. Every example is a complete config file.

### `models.default`

Model for every step that has no entry of its own.

- **Type and values:** non-empty string
- **Default:** `inherit` (the model of the session that runs the step)
- **Effect on `tier.md`:** every Steps line without its own entry reads `<step> — <model>`; it gets ` (config)` when the model is not `inherit`.
- **Read by:** ship-plan
- **Validation:** not a non-empty string: `models.default: must be a non-empty string`.

```json
{ "models": { "default": "fast-model" } }
```

### `models.<step>`

Model for one step id (see Step ids). Replaces `models.default` for that step.

- **Type and values:** non-empty string, under a key from the Step ids list
- **Default:** none
- **Effect on `tier.md`:** that step's line reads `<step> — <model> (config)` when the model is not `inherit`.
- **Read by:** ship-plan
- **Validation:** an id not in the list: `models.<key>: unknown key`; a non-string value: `models.<step>: must be a non-empty string`.

```json
{ "models": { "build": "fast-model", "fix": "strong-model" } }
```

### `orchestrator.model`

Model the run's orchestrator uses.

- **Type and values:** non-empty string
- **Default:** `inherit` (the model of the session that starts the run)
- **Effect on `tier.md`:** `ORCHESTRATOR: <model> <effort>`, marked when either value differs from `inherit high`.
- **Read by:** approve-plan
- **Validation:** non-string: `orchestrator.model: must be a non-empty string`.

```json
{ "orchestrator": { "model": "strong-model" } }
```

### `orchestrator.effort`

Effort level of the orchestrator.

- **Type and values:** one of `low`, `medium`, `high`, `xhigh`, `max`
- **Default:** `high`
- **Effect on `tier.md`:** the second word of the `ORCHESTRATOR:` line.
- **Read by:** approve-plan
- **Validation:** other value: `orchestrator.effort: must be one of low, medium, high, xhigh, max`.

```json
{ "orchestrator": { "effort": "xhigh" } }
```

### `delivery`

How a run ends. `pr` opens a pull request; `draft-pr` opens it as a draft; `push` pushes the branch and prints its link; `local` commits on the branch only.

- **Type and values:** one of `pr`, `draft-pr`, `push`, `local`
- **Default:** `pr`
- **Effect on `tier.md`:** `DELIVERY: <mode>`, marked when not `pr`. See Delivery modes.
- **Read by:** ship-plan, approve-plan
- **Validation:** other value: `delivery: must be one of pr, draft-pr, push, local`.

```json
{ "delivery": "local" }
```

### `tier.full`

Runs every check on every change, like `--full`. The walkthrough still needs a fixture, and `steps.skip` still applies.

- **Type and values:** `true` or `false`
- **Default:** `false`
- **Effect on `tier.md`:** `CHECKS: full (config)`.
- **Read by:** pick-tier (`tier.mjs`)
- **Validation:** not a boolean: `tier.full: must be true or false`. The old key stops the run: `tier.force: replaced by tier.full (true or false)`.

```json
{ "tier": { "full": true } }
```

### `tier.substantialLines`

Changed lines that make a source file count as substantial.

- **Type and values:** positive integer
- **Default:** `10`
- **Effect on `tier.md`:** the `substantial source files (N+ changed lines)` signal, which decides `big`.
- **Read by:** pick-tier (`tier.mjs`)
- **Validation:** zero, negative or non-integer: `tier.substantialLines: must be a positive integer`.

```json
{ "tier": { "substantialLines": 50 } }
```

### `tier.bigFiles`

Most substantial source files a change may have before it counts as big. Only a measured diff can be big; a file-list estimate has no line counts.

- **Type and values:** positive integer
- **Default:** `5`
- **Effect on `tier.md`:** adds or removes `big` in `CHECKS:`, so the structure and tests angles and the spec check.
- **Read by:** pick-tier (`tier.mjs`)
- **Validation:** zero, negative or non-integer: `tier.bigFiles: must be a positive integer`. The old key stops the run: `tier.maxMediumFiles: replaced by tier.bigFiles`.

```json
{ "tier": { "bigFiles": 8 } }
```

### `tier.sensitivePaths`

Extra regular expressions, tested case-insensitively against each changed path, added to the built-in sensitive list. A match makes the change sensitive and the loop phased.

- **Type and values:** array of regex strings
- **Default:** `[]`
- **Effect on `tier.md`:** matching files appear in the `sensitive:` signal.
- **Read by:** pick-tier (`tier.mjs`)
- **Validation:** not an array: `tier.sensitivePaths: must be an array of strings`; a bad pattern: `tier.sensitivePaths[0]: invalid regex "("`.

```json
{ "tier": { "sensitivePaths": ["(^|/)billing/"] } }
```

### `loop`

Replaces the computed build loop.

- **Type and values:** `micro`, `simple`, `phased` or `null`
- **Default:** `null` (computed: sensitive is `phased`, more than 3 phases is `simple`, else `micro`)
- **Effect on `tier.md`:** `LOOP: <loop> (config)` when it differs from the computed loop. A measured rewrite keeps the `LOOP:` line already there, because the build already ran.
- **Read by:** approve-plan, ship-plan
- **Validation:** other value: `loop: must be one of micro, simple, phased`.

```json
{ "loop": "simple" }
```

### `steps.skip`

Step ids to leave out of the run.

- **Type and values:** array of step ids
- **Default:** `[]`
- **Effect on `tier.md`:** the step leaves the Steps list and joins Skipped. `review` also skips `falsify`, and `fix` too unless the walkthrough or the spec check still runs. `full (user)` overrides this key. An id the run does not list anyway changes nothing.
- **Read by:** ship-plan
- **Validation:** an unknown id: `steps.skip: unknown step id "x"`; `build`, `verify` or `delivery`: `steps.skip: step build cannot be skipped`.

```json
{ "steps": { "skip": ["browser-walkthrough"] } }
```

### `baseBranch`

Branch a run starts from, is measured against and merges into.

- **Type and values:** non-empty string
- **Default:** `auto`: the branch `origin/HEAD` points to, else the one of `main` or `master` that exists locally, else it stays `auto` and the caller asks the host
- **Effect on `tier.md`:** `BASE_BRANCH: <resolved name>`, without a leading `origin/`, marked ` (config)` when the key is not `auto`. A name already in the file is kept while the key is `auto`. `--base auto` measures against it.
- **Read by:** approve-plan, ship-plan
- **Validation:** empty or non-string: `baseBranch: must be a non-empty string`.

```json
{ "baseBranch": "develop" }
```

### `branchPrefix`

Prefix put before the task slug in the run's branch name.

- **Type and values:** string, may be empty
- **Default:** empty
- **Effect on `tier.md`:** `BRANCH_PREFIX: <value>`, or `none` when empty; marked when set.
- **Read by:** approve-plan
- **Validation:** non-string: `branchPrefix: must be a string`.

```json
{ "branchPrefix": "ai/" }
```

### `fixture`

Folder of the committed fake backend the browser walkthrough runs against.

- **Type and values:** non-empty repo-relative path
- **Default:** `.harness/`
- **Effect on `tier.md`:** `FIXTURE: <path>`, marked when not `.harness/`.
- **Read by:** approve-plan, taste-test
- **Validation:** absolute path: `fixture: must be a repo-relative path`.

```json
{ "fixture": "e2e/fixture/" }
```

## Interactions

- `--full` and a `(user)` `CHECKS:` line beat `tier.full`, which beats the measured answers.
- `loop` replaces the computed loop whatever the checks.
- `steps.skip: ["review"]` also skips `falsify`; `fix` stays when the walkthrough or the spec check still runs.
- `delivery: "local"` pushes nothing; the run still works on a new branch.
- A `(user)` line in `tier.md` (`CHECKS`, `LOOP`, `DELIVERY`, `ORCHESTRATOR`, `BASE_BRANCH`, `BRANCH_PREFIX`, `FIXTURE`, or a step line) beats `(config)`, survives a rewrite and drives what is measured.
- Objects merge key by key across files, so a repo file can set `delivery` and still take `models` from the user file; arrays and scalars replace.

## `tier.md` lines

| Line | Source key | Default |
|---|---|---|
| `CONFIG:` | the files read | `none` |
| `DELIVERY:` | `delivery` | `pr` |
| `ORCHESTRATOR:` | `orchestrator.model`, `orchestrator.effort` | `inherit high` |
| `BASE_BRANCH:` | `baseBranch` | `auto`, written resolved |
| `BRANCH_PREFIX:` | `branchPrefix` | `none` |
| `FIXTURE:` | `fixture` | `.harness/` |

## Delivery modes

| Mode | Pull request | Push | CI status |
|---|---|---|---|
| `pr` | opened (`gh pr create`, `glab mr create`, `tea pr create` or the Gitea API) | yes | read |
| `draft-pr` | opened as a draft (`--draft`; Gitea title prefixed `WIP: `) | yes | read |
| `push` | none; the branch link is printed | yes | read |
| `local` | none | no; the report says `branch <x>, not pushed` | skipped |

If the host cannot be automated, `pr` and `draft-pr` fall back to printing the link, and say it was not opened as a draft when that applies.

## Full example

```json
{
  "models": { "default": "inherit", "build": "fast-model", "fix": "strong-model" },
  "orchestrator": { "model": "strong-model", "effort": "high" },
  "delivery": "draft-pr",
  "tier": { "substantialLines": 20, "sensitivePaths": ["(^|/)billing/"] },
  "steps": { "skip": ["browser-walkthrough"] },
  "baseBranch": "develop",
  "branchPrefix": "ai/",
  "fixture": "e2e/fixture/"
}
```

## Step ids

In run order: `build`, `simplify`, `context-pack`, `browser-walkthrough`, `review`, `spec-check`, `falsify`, `fix`, `verify`, `delivery`.

`ci-status` is no longer a step (delivery reports CI): a config that still names it in `models` or `steps.skip` stops as unknown.

## Validation errors

Each message is `workflow config <file>: <key>: <problem>`, printed to stderr with exit code 2. An unknown key at any level, a wrong type, a value outside its enum, an unknown
or unskippable step id, or a regex `new RegExp` rejects stops the run before any
work starts: stderr names the file and the key (for example
`workflow config /repo/.agents/workflow.json: modles: unknown key`) and the exit
code is 2. Unreadable JSON exits 2 and names the file.
