#!/usr/bin/env node
// Decide which checks a change needs, from a diff or from a list of files.
//
//   node tier.mjs --base auto                     measure against the base branch
//   node tier.mjs --base origin/develop           measure against a named ref
//   node tier.mjs --files a.vue,b.ts              estimate from a file list
//   node tier.mjs --base auto --out .plans/task/tier.md
//   node tier.mjs --files a.vue,b.ts --phases 4   count tasks.md phases for the loop
//   node tier.mjs --files a.vue,b.ts --full       run every check
//
// Settings come from <repo>/.agents/workflow.json and ~/.agents/workflow.json
// (see CONFIG.md); an invalid file or an unusable base exits 2.
//
// Four questions about the change add or remove steps: sensitive, screen, big,
// docs only. Lines in --out marked (user) are kept, without any note after the
// mark, and drive the result.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
};
const base = opt("--base");
const filesArg = opt("--files");
const out = opt("--out");
const end = opt("--end");
const phasesArg = opt("--phases");
const phases = phasesArg === null ? 0 : Number(phasesArg);
const fail = (msg) => {
  console.error(msg);
  process.exit(2);
};
if (phasesArg !== null && !Number.isInteger(phases)) fail("--phases takes a whole number");
const USAGE =
  "usage: tier.mjs --base <ref|auto> [--end <ref>] | --files <a,b,c> [--phases <n>] [--full] [--out <file>]";
if (args.includes("--tier")) fail(`--tier was removed; use --full to run every check\n${USAGE}`);
if (!base && !filesArg) fail(USAGE);

// In run order. A label never changes with the answers, so (user) lines match.
const STEPS = [
  ["build", "Build"],
  ["simplify", "Simplify and deslop"],
  ["context-pack", "Context pack"],
  ["browser-walkthrough", "Browser walkthrough"],
  ["review", "Review"],
  ["spec-check", "Spec check"],
  ["falsify", "Falsify"],
  ["fix", "Fix, once"],
  ["verify", "Verify"],
  ["delivery", "Delivery"],
];
const STEP_IDS = STEPS.map(([id]) => id);
const UNSKIPPABLE = ["build", "verify", "delivery"];
const DEFAULTS = {
  models: { default: "inherit" },
  orchestrator: { model: "inherit", effort: "high" },
  delivery: "pr",
  tier: { full: false, substantialLines: 10, bigFiles: 5, sensitivePaths: [] },
  loop: null,
  steps: { skip: [] },
  baseBranch: "auto",
  branchPrefix: "",
  fixture: ".harness/",
};

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const merge = (a, b) => {
  if (!isObj(a) || !isObj(b)) return b;
  const r = { ...a };
  for (const k of Object.keys(b)) r[k] = k in a ? merge(a[k], b[k]) : b[k];
  return r;
};

// Throws "<key>: <problem>"; the caller adds the file.
const validate = (c) => {
  const bad = (key, msg) => {
    throw new Error(`${key}: ${msg}`);
  };
  const keys = (o, key, allowed) => {
    if (!isObj(o)) bad(key || "(top level)", "must be an object");
    for (const k of Object.keys(o)) {
      if (!allowed.includes(k)) bad(key ? `${key}.${k}` : k, "unknown key");
    }
  };
  const str = (v, key) => {
    if (typeof v !== "string" || !v) bad(key, "must be a non-empty string");
  };
  const oneOf = (v, key, list) => {
    if (!list.includes(v)) bad(key, `must be one of ${list.join(", ")}`);
  };
  const posInt = (v, key) => {
    if (!Number.isInteger(v) || v < 1) bad(key, "must be a positive integer");
  };
  keys(c, "", Object.keys(DEFAULTS));
  if ("models" in c) {
    keys(c.models, "models", ["default", ...STEP_IDS]);
    for (const k of Object.keys(c.models)) str(c.models[k], `models.${k}`);
  }
  if ("orchestrator" in c) {
    keys(c.orchestrator, "orchestrator", ["model", "effort"]);
    if ("model" in c.orchestrator) str(c.orchestrator.model, "orchestrator.model");
    if ("effort" in c.orchestrator) {
      oneOf(c.orchestrator.effort, "orchestrator.effort", ["low", "medium", "high", "xhigh", "max"]);
    }
  }
  if ("delivery" in c) oneOf(c.delivery, "delivery", ["pr", "draft-pr", "push", "local"]);
  if ("tier" in c) {
    const t = c.tier;
    if (isObj(t) && "force" in t) bad("tier.force", "replaced by tier.full (true or false)");
    if (isObj(t) && "maxMediumFiles" in t) bad("tier.maxMediumFiles", "replaced by tier.bigFiles");
    keys(t, "tier", Object.keys(DEFAULTS.tier));
    if ("full" in t && typeof t.full !== "boolean") bad("tier.full", "must be true or false");
    if ("substantialLines" in t) posInt(t.substantialLines, "tier.substantialLines");
    if ("bigFiles" in t) posInt(t.bigFiles, "tier.bigFiles");
    if ("sensitivePaths" in t) {
      if (!Array.isArray(t.sensitivePaths)) bad("tier.sensitivePaths", "must be an array of strings");
      t.sensitivePaths.forEach((p, i) => {
        const key = `tier.sensitivePaths[${i}]`;
        str(p, key);
        try {
          new RegExp(p, "i");
        } catch {
          bad(key, `invalid regex ${JSON.stringify(p)}`);
        }
      });
    }
  }
  if ("loop" in c && c.loop !== null) oneOf(c.loop, "loop", ["micro", "simple", "phased"]);
  if ("steps" in c) {
    keys(c.steps, "steps", ["skip"]);
    if ("skip" in c.steps) {
      if (!Array.isArray(c.steps.skip)) bad("steps.skip", "must be an array of step ids");
      for (const id of c.steps.skip) {
        if (!STEP_IDS.includes(id)) bad("steps.skip", `unknown step id ${JSON.stringify(id)}`);
        if (UNSKIPPABLE.includes(id)) bad("steps.skip", `step ${id} cannot be skipped`);
      }
    }
  }
  if ("baseBranch" in c) str(c.baseBranch, "baseBranch");
  if ("branchPrefix" in c && typeof c.branchPrefix !== "string") bad("branchPrefix", "must be a string");
  if ("fixture" in c) {
    str(c.fixture, "fixture");
    if (path.isAbsolute(c.fixture)) bad("fixture", "must be a repo-relative path");
  }
};

// No shell: a ref from config or tier.md must never be expanded.
const git = (...a) =>
  execFileSync("git", a, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28 });
const tryGit = (...a) => {
  try {
    return git(...a).trim();
  } catch {
    return null;
  }
};
const repoRoot = tryGit("rev-parse", "--show-toplevel") || process.cwd();
const configPaths = [
  path.join(repoRoot, ".agents", "workflow.json"),
  path.join(os.homedir(), ".agents", "workflow.json"),
].filter((p, i, all) => all.indexOf(p) === i && fs.existsSync(p));
let config = DEFAULTS;
// Lowest first: user file, then repo file.
for (const file of [...configPaths].reverse()) {
  try {
    const c = JSON.parse(fs.readFileSync(file, "utf8"));
    validate(c);
    config = merge(config, c);
  } catch (e) {
    fail(`workflow config ${file}: ${e.message}`);
  }
}
// A value that differs from the built-in default is marked.
const mark = (v, d) => (JSON.stringify(v) === JSON.stringify(d) ? "" : " (config)");

const IGNORED = [
  /(^|\/)node_modules\//,
  /(^|\/)\.nuxt\//,
  /(^|\/)\.output\//,
  /(^|\/)dist\//,
  /(^|\/)build\//,
  /(^|\/)\.harness\/\.runtime\//,
  /package-lock\.json$/,
  /pnpm-lock\.yaml$/,
  /yarn\.lock$/,
  /(^|\/)package\.json$/,
];
const DOC = /\.(md|mdx|rst|txt)$/i;
// Text files that decide what gets installed or built.
const BUILD_TXT = /(^|\/)((requirements|constraints)[^/]*\.txt|requirements\/.+\.txt|CMakeLists\.txt)$/i;
const TEST = /(\.test\.|\.spec\.|^tests?\/|__tests__\/|\/tests?\/)(\w*\.)?(ts|tsx|js|jsx|vue)$/i;
const LOCK = /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$/i;

// Sensitive: authentication, authorization, the server API, the database and
// the pipeline. Routing, middleware, pages and components are everyday work.
const SENSITIVE = [
  /(^|\/)[^/]*auth[^/]*(\/|$)/i,
  /(^|\/)(login|session|session-?storage|permission|permissions|role|roles|acl)(\/|$)/i,
  /(^|\/)server\/api\//i,
  /(^|\/)(migrations?|schema|seed)(\/|$)/i,
  /(^|\/)\.env/i,
  /(^|\/)docker-compose/i,
  /(^|\/)Dockerfile/i,
  /(^|\/)Jenkinsfile$/i,
  /(^|\/)\.github\/workflows\//i,
  /(^|\/)\.gitea\/workflows\//i,
  /(^|\/)\.gitlab-ci\.yml$/i,
];
const USER_VISIBLE = [
  /(^|\/)(pages|views|components|features|app|templates|styles|ui)(\/|$)/i,
  /\.(vue|jsx|tsx|svelte|html|css|scss)$/i,
];

const SENSITIVE_ALL = [
  ...SENSITIVE,
  ...config.tier.sensitivePaths.map((p) => new RegExp(p, "i")),
];
const isSensitive = (f) => SENSITIVE_ALL.some((re) => re.test(f));
const isUserVisible = (f) => USER_VISIBLE.some((re) => re.test(f));
// Markdown in a skill folder is what the agent runs, so it is code.
const isSkill = (f) => {
  if (!/\.mdx?$/i.test(f)) return false;
  if (path.posix.basename(f) === "SKILL.md") return true;
  for (let d = path.posix.dirname(f); d !== "." && d !== "/"; d = path.posix.dirname(d)) {
    if (fs.existsSync(path.join(repoRoot, d, "SKILL.md"))) return true;
  }
  return false;
};
const isDoc = (f) => DOC.test(f) && !BUILD_TXT.test(f) && !isSkill(f);
const isTest = (f) => TEST.test(f);

// Read the old file first: kept lines drive what is measured below.
const prev = out && fs.existsSync(out) ? fs.readFileSync(out, "utf8").replace(/\r/g, "") : "";
const kept = (key) => {
  const v = (prev.match(new RegExp(`^${key}: (.+?) \\(user\\)`, "m")) || [])[1];
  if (key !== "BASE_BRANCH") return v;
  return v === "auto" ? undefined : v?.replace(/^origin\//, ""); // auto names no branch
};

const resolveBase = () => {
  if (kept("BASE_BRANCH")) return kept("BASE_BRANCH");
  if (config.baseBranch !== "auto") return config.baseBranch;
  // An unmarked name was resolved earlier in this run.
  const earlier = (prev.match(/^BASE_BRANCH: (\S+)$/m) || [])[1];
  if (earlier && earlier !== "auto") return earlier;
  const head = tryGit("symbolic-ref", "-q", "refs/remotes/origin/HEAD");
  if (head) return head.replace(/^refs\/remotes\/origin\//, "");
  const local = ["main", "master"].filter((b) => tryGit("rev-parse", "-q", "--verify", `refs/heads/${b}`));
  return local.length === 1 ? local[0] : "auto";
};
const baseBranch = resolveBase().replace(/^origin\//, "");

// Of origin/<name> and <name>, the one HEAD is fewest commits ahead of.
const closestRef = (name) => {
  if (name === "auto") fail("--base auto: no base branch found; set baseBranch or pass --base <ref>");
  const refs = [`origin/${name}`, name]
    .map((ref) => [ref, tryGit("rev-list", "--count", "--end-of-options", `${ref}..HEAD`)])
    .filter(([, n]) => n !== null)
    .sort((a, b) => a[1] - b[1]);
  if (!refs.length) fail(`--base auto: base branch ${name} not found, locally or on origin`);
  return refs[0][0];
};

const perFile = new Map(); // path -> changed lines, before IGNORED
const movedFrom = []; // old names of renames: they answer sensitive, screen and docs, not the counts
let mode = "estimate";
let baseLabel = "";

const numstat = (range) => {
  let text;
  try {
    text = git("diff", "--numstat", "-z", "-M", "--end-of-options", range);
  } catch {
    fail(`cannot diff ${range}: unknown ref, no merge base, or not a git repository`);
  }
  const parts = text.split("\0");
  for (let i = 0; i < parts.length; i++) {
    const m = parts[i].match(/^(\d+|-)\t(\d+|-)\t([\s\S]*)$/);
    if (!m) continue;
    // A rename has an empty path, then the old and new names.
    if (!m[3]) movedFrom.push(parts[i + 1]);
    const f = m[3] || parts[(i += 2)];
    perFile.set(f, (perFile.get(f) || 0) + (Number(m[1]) || 0) + (Number(m[2]) || 0));
  }
};

if (base) {
  mode = "measure";
  baseLabel = base === "auto" ? closestRef(baseBranch) : base;
  if (end) numstat(`${baseLabel}...${end}`);
  else {
    // One diff from the fork point to the working tree: uncommitted tracked changes count, net.
    const fork = tryGit("merge-base", "--end-of-options", baseLabel, "HEAD");
    if (!fork) fail(`cannot diff ${baseLabel}: unknown ref, no merge base, or not a git repository`);
    numstat(fork);
  }
} else {
  for (const f of filesArg.split(",")) if (f.trim()) perFile.set(f.trim(), 0);
}

const all = [...perFile.keys()];
const isCounted = (f) => !IGNORED.some((re) => re.test(f));
const files = all.filter(isCounted);
const paths = [...files, ...movedFrom.filter(isCounted)];
const lines = files.reduce((n, f) => n + perFile.get(f), 0);
const sensitive = paths.filter(isSensitive);
const visible = paths.filter(isUserVisible);
const tests = files.filter(isTest);
const sourceFiles = files.filter((f) => !isTest(f) && !isDoc(f) && !LOCK.test(f));
// A file that changed by a line or two is not a big change, however many there are.
const SUBSTANTIAL_LINES = config.tier.substantialLines;
const substantial = sourceFiles.filter((f) => perFile.get(f) >= SUBSTANTIAL_LINES);
// Decided before lockfiles and package.json are dropped.
const docOnly = all.length > 0 && [...all, ...movedFrom].every(isDoc);

const answers = docOnly
  ? ["docs"]
  : [
      sensitive.length > 0 && "sensitive",
      visible.length > 0 && "screen",
      mode === "measure" && substantial.length > config.tier.bigFiles && "big",
    ].filter(Boolean);

let checks = answers.join(", ") || "basic";
let checksMark = "";
if (args.includes("--full")) [checks, checksMark] = ["full", " (user)"];
else if (kept("CHECKS")) [checks, checksMark] = [kept("CHECKS"), " (user)"];
else if (config.tier.full) [checks, checksMark] = ["full", " (config)"];
const words = checks.split(",").map((w) => w.trim());
for (const w of words) {
  if (!["basic", "docs", "full", "sensitive", "screen", "big"].includes(w)) {
    fail(`${out}: CHECKS: unknown word ${JSON.stringify(w)}`);
  }
}
const full = words.includes("full");
const has = (w) => full || words.includes(w);
const docs = !full && words.includes("docs");

// Full does not invent sensitivity: the loop follows what was measured.
const loopSensitive = full ? sensitive.length > 0 : !docs && words.includes("sensitive");
const computedLoop = loopSensitive ? "phased" : phases > 3 ? "simple" : "micro";
// In measure mode the build already ran, so its loop stands.
const oldLoop = (prev.match(/^LOOP: (.+)$/m) || [])[1];
const loop = kept("LOOP")
  ? `${kept("LOOP")} (user)`
  : mode === "measure" && oldLoop
    ? oldLoop
    : config.loop
      ? `${config.loop}${mark(config.loop, computedLoop)}`
      : computedLoop;

// (user) step lines are read from Steps and Skipped alike. Old labels match by
// their leading words.
const OLD_LABELS = { "Correctness review": "review", Simplify: "simplify", Fix: "fix", Push: "delivery" };
const userModels = new Map();
const unknownUserLines = [];
for (const m of prev.matchAll(/^(?:\d+\.|-) (.+?) — (.+?) \(user\)/gm)) {
  const step =
    STEPS.find(([, label]) => m[1].startsWith(label))?.[0] ||
    Object.entries(OLD_LABELS).find(([label]) => m[1].startsWith(label))?.[1];
  if (step) userModels.set(step, m[2]);
  else unknownUserLines.push(m[0].replace(/^(\d+\.|-) /, ""));
}

const fixture = kept("FIXTURE") || config.fixture;
const hasFixture = fs.existsSync(path.resolve(repoRoot, fixture));
const skip = new Set(checksMark === " (user)" && full ? [] : config.steps.skip);
if (skip.has("review")) skip.add("falsify");
const listed = new Set(UNSKIPPABLE);
const add = (id, when = true) => when && !skip.has(id) && listed.add(id);
if (!docs) {
  add("simplify");
  add("context-pack");
  add("browser-walkthrough", has("screen") && hasFixture);
  add("review");
  add("spec-check", has("big"));
  add("falsify");
  // Fix needs something that can find work for it.
  add("fix", ["review", "browser-walkthrough", "spec-check"].some((id) => listed.has(id)));
}

const stepLines = [];
const skippedLines = [];
for (const [id, label] of STEPS) {
  const user = userModels.has(id) ? `${label} — ${userModels.get(id)} (user)` : null;
  const noFixture = id === "browser-walkthrough" && !docs && has("screen") && !hasFixture && !skip.has(id);
  if (listed.has(id)) {
    const model = config.models[id] || config.models.default;
    stepLines.push(user || `${label} — ${model}${mark(model, DEFAULTS.models.default)}`);
    continue;
  }
  if (noFixture) skippedLines.push(`browser walkthrough: no fixture at ${fixture}`);
  if (user) skippedLines.push(user);
  else if (!noFixture) skippedLines.push(id.replace("-", " "));
}
skippedLines.push(...unknownUserLines);

const angles = !listed.has("review")
  ? "none"
  : [
      "correctness",
      has("sensitive") && "security",
      has("big") && "structure",
      has("big") && "tests",
      has("sensitive") && "check-impact",
    ]
      .filter(Boolean)
      .join(", ");

// A (user) line wins over the config value.
const setting = (key, value, note) =>
  `${key}: ${kept(key) ? `${kept(key)} (user)` : `${value}${note}`}`;
const list = (a) => (a.length ? a.join(", ") : "none");

const md = `# Tier

CHECKS: ${checks}${checksMark}
ANGLES: ${angles}
LOOP: ${loop}
MODE: ${mode}
BASE: ${baseLabel || "(file list)"}
FILES: ${files.length}
SOURCE: ${sourceFiles.length}
LINES: ${lines > 0 ? `+${lines}` : "(not measured)"}
CONFIG: ${configPaths.length ? configPaths.join(", ") : "none"}
${setting("DELIVERY", config.delivery, mark(config.delivery, DEFAULTS.delivery))}
${setting("ORCHESTRATOR", `${config.orchestrator.model} ${config.orchestrator.effort}`, mark(config.orchestrator, DEFAULTS.orchestrator))}
${setting("BASE_BRANCH", baseBranch, mark(config.baseBranch, DEFAULTS.baseBranch))}
${setting("BRANCH_PREFIX", config.branchPrefix || "none", mark(config.branchPrefix, DEFAULTS.branchPrefix))}
${setting("FIXTURE", config.fixture, mark(config.fixture, DEFAULTS.fixture))}

## Signals
- sensitive: ${list(sensitive)}
- user-visible: ${list(visible)}
- tests: ${list(tests)}
- changed source files without a test: ${list(sourceFiles)}
- substantial source files (${SUBSTANTIAL_LINES}+ changed lines): ${
  mode === "measure" ? list(substantial) : "not measured"
}

## Steps
${stepLines.map((s, i) => `${i + 1}. ${s}`).join("\n")}

## Skipped
${skippedLines.length ? skippedLines.map((s) => `- ${s}`).join("\n") : "- none"}
`;

if (out) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, md);
  console.log(`checks ${checks} -> ${out}`);
} else {
  process.stdout.write(md);
}
