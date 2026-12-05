/* `vp run verify`: every check of an app, one verdict (docs/design/tasks.md, What a developer sees).
 *
 *   vp run verify                 runs every stage to its end, whatever fails, then prints one summary
 *   vp run verify --stage NAME    runs the stages named, each --stage one, in their order
 *   vp run verify --json          prints the report as one line of JSON, VerifyReport (verify-report.ts)
 *   vp run verify --log           prints a summary of the runs the app's git folder has logged (verify-log.ts), and
 *                                 runs no stage; with --json, as one line of JSON
 *   vp run verify --no-format     formats nothing, so a file vp fmt would rewrite fails the lint stage, as in CI
 *
 * Before the lint stage it formats each file `vp fmt` would rewrite, and says which in one line, since formatting
 * needs no judgment and was the stage agents' runs failed on most. In CI, which `CI` or Azure Pipelines' `TF_BUILD`
 * names, and with `--no-format`, as the hooks run it, it writes nothing: a file not formatted there is a commit not
 * formatted, and fails.
 *
 * The stages are sync, client, fixtures, config, lint, types, tests, build, budget and suppressions. Each failure is
 * one ERROR line that ends with its fix, and in the JSON its file, line, rule, message and fix. When every stage runs
 * and passes on a commit with nothing uncommitted, it records the commit for `vp run review`. Every run appends what it
 * found to its log, in the app's git folder. The preset passes the app's budget as `--budget ROUTE=JS,CSS`, as it does
 * to `vp run budget`. */

import path from "node:path";
import { fileURLToPath } from "node:url";

import { budgetTask } from "./budget.ts";
import { checkFixtures } from "./fixture-files.ts";
import { recordCheck } from "./review.ts";
import { readArgs } from "./task-args.ts";
import type { TaskSpec } from "./task-args.ts";
import { TaskError } from "./task-error.ts";
import type { Verdict } from "./task-error.ts";
import { suppressionsIn } from "./suppressions.ts";
import { driftProblems, planSync, syncedApp } from "./sync.ts";
import { buildFindings } from "./verify-build.ts";
import { appendVerifyLog, verifyLogText } from "./verify-log.ts";
import { findingOfLine, listed, reportOf, reportText, stageNames } from "./verify-report.ts";
import type { Finding, StageName, StageRun } from "./verify-report.ts";
import { testFindings } from "./verify-tests.ts";
import { formatApp, inCi, lintFindings, runNode, typeFindings, unread } from "./verify-tools.ts";

/** The client tasks' script, beside this module, as the preset names it. */
const clientScript = fileURLToPath(
  new URL(import.meta.url.endsWith(".ts") ? "client.ts" : "client.mjs", import.meta.url),
);

interface Options {
  readonly budget: readonly string[];
  /** Whether to format the app's files before the lint stage: not in CI, and not with `--no-format`. */
  readonly format: boolean;
  readonly json: boolean;
  /** Whether to print the log's summary rather than run the stages. */
  readonly log: boolean;
  readonly stages: readonly StageName[];
  /** Whether every stage runs, as only a whole run is recorded for `vp run review`. */
  readonly whole: boolean;
}

interface Run {
  readonly root: string;
  readonly options: Options;
  /** Whether this run's build stage passed, `undefined` until it has run. */
  built?: boolean;
}

type Stage = (run: Run) => Promise<readonly Finding[]> | readonly Finding[];

/** The findings of a framework task that throws its ERROR lines, as `vp run sync --check` does. */
async function linesOf(task: () => Promise<unknown>): Promise<readonly Finding[]> {
  try {
    await task();
    return [];
  } catch (error) {
    if (!(error instanceof TaskError)) {
      throw error;
    }
    return error.message
      .split("\n")
      .filter((line) => line.startsWith("ERROR "))
      .map((line) => findingOfLine(line));
  }
}

/** The drift check's problems for the `sync` stage or the `config` stage; an app that holds no framework file, as
 * ctzd's, has none for `sync`. */
async function drift(root: string, part: "config" | "sync"): Promise<readonly Finding[]> {
  const plan = await planSync(root);
  if (part === "sync" && !(await syncedApp(root, plan))) {
    return [];
  }
  const problems = await driftProblems(root, plan);
  return problems[part].map(({ file, text }) => findingOfLine(text, file));
}

/** The client check's ERROR lines, or, when it fails without one, as a child that cannot start or crashes, the one
 * finding that says it could not be read: a check that did not finish never passes. */
function clientFindings(root: string): readonly Finding[] {
  const ran = runNode(root, [clientScript, "check"]);
  const found = ran.stderr
    .split("\n")
    .filter((line) => line.startsWith("ERROR "))
    .map((line) => findingOfLine(line));
  return ran.status !== 0 && found.length === 0 ? unread("vp run client-check", ran) : found;
}

const notWeighed =
  "ERROR the budget was not weighed, since the build failed: fix the build stage's ERROR lines, then run vp run verify --stage build --stage budget.";

/** Each route over its budget, against this run's build, or a build of its own when the run has no build stage. */
async function budgetFindings(run: Run): Promise<readonly Finding[]> {
  const { budget } = run.options;
  if (budget.length === 0) {
    return [];
  }
  const built = run.built ?? buildFindings(run.root).length === 0;
  if (!built) {
    return [findingOfLine(notWeighed)];
  }
  return linesOf(async () => budgetTask(run.root, budget));
}

async function suppressionFindings(root: string): Promise<readonly Finding[]> {
  const found = await suppressionsIn(root);
  return found.flatMap(({ file, line, refusal }) =>
    refusal === undefined
      ? []
      : [findingOfLine(refusal.replace(/^ERROR /u, `ERROR ${file}:${String(line)}: `))],
  );
}

const stages: Readonly<Record<StageName, Stage>> = {
  budget: budgetFindings,
  build: (run) => {
    const found = buildFindings(run.root);
    run.built = found.length === 0;
    return found;
  },
  client: ({ root }) => clientFindings(root),
  config: async ({ root }) => drift(root, "config"),
  fixtures: async ({ root }) => linesOf(async () => checkFixtures(root)),
  lint: ({ root }) => lintFindings(root),
  suppressions: async ({ root }) => suppressionFindings(root),
  sync: async ({ root }) => drift(root, "sync"),
  tests: ({ root }) => testFindings(root),
  types: ({ root }) => typeFindings(root),
};

const usage = `run vp run verify, with --stage NAME for each stage to run alone, of ${stageNames.join(", ")}, --json for the report as JSON and --no-format to format nothing, or vp run verify --log for a summary of the runs logged`;

const spec: TaskSpec = {
  // `--budget ROUTE=JS,CSS`, one a route, is the preset's: it passes the app's budgets to the budget stage.
  flags: { budget: { value: true }, json: {}, log: {}, "no-format": {}, stage: { value: true } },
  most: 0,
  task: "vp run verify",
  usage,
};

function isStage(name: string): name is StageName {
  return (stageNames as readonly string[]).includes(name);
}

/** The options `args` give, or a failure that names the one it cannot read. */
function optionsOf(args: readonly string[]): Options {
  const read = readArgs(args, spec);
  const unknown = read.values("stage").find((name) => !isStage(name));
  if (unknown !== undefined) {
    throw new TaskError(`ERROR ${unknown} is no stage of vp run verify: ${usage}.`);
  }
  if (read.has("log") && read.has("stage")) {
    throw new TaskError(
      "ERROR vp run verify --log summarises the runs logged and runs no stage, so it takes no --stage: run vp run verify --log, with --json for the summary as JSON.",
    );
  }
  const named = new Set(read.values("stage"));
  const whole = named.size === 0;
  return {
    budget: read.values("budget"),
    format: !read.has("no-format") && !inCi(),
    json: read.has("json"),
    log: read.has("log"),
    stages: stageNames.filter((name) => whole || named.has(name)),
    whole,
  };
}

async function runStage(run: Run, name: StageName): Promise<StageRun> {
  const start = performance.now();
  let findings: readonly Finding[] = [];
  try {
    findings = await stages[name](run);
  } catch (error) {
    findings =
      error instanceof TaskError
        ? error.message.split("\n").map((line) => findingOfLine(line))
        : [
            findingOfLine(
              `ERROR the ${name} stage failed: ${String(error)}; run vp run verify --stage ${name} again, and report the message if it repeats.`,
            ),
          ];
  }
  return { findings, ms: Math.round(performance.now() - start), name };
}

/** Each of `names`, one at a time, in order: the tests, the build and the budget each take every core, and the budget
 * weighs the build. */
async function runStages(run: Run, names: readonly StageName[]): Promise<readonly StageRun[]> {
  const [name, ...rest] = names;
  if (name === undefined) {
    return [];
  }
  const first = await runStage(run, name);
  return [first, ...(await runStages(run, rest))];
}

/** The line that names the files verify formatted, or none when it formatted none. */
function formattedLine(files: readonly string[]): string {
  return files.length === 0
    ? ""
    : `Formatted ${String(files.length)} file${files.length === 1 ? "" : "s"}: ${listed(files)}.`;
}

/** The verdict of the stages `ran`, logged, and recorded for `vp run review` when every stage ran and passed. */
async function verdictOf({ options, root }: Run, ran: readonly StageRun[]): Promise<Verdict> {
  const report = reportOf(ran);
  await appendVerifyLog(root, report);
  const recorded = report.ok && options.whole ? await recordCheck(root) : undefined;
  return { failed: !report.ok, text: reportText(ran, { json: options.json, recorded }) };
}

/** What verify prints: the report, after the line that names the files it formatted; with `--json`, that line goes
 * to stderr, so the report stays the one line on stdout. */
function withFormatted(formatted: string, text: string, json: boolean): string {
  if (formatted === "") {
    return text;
  }
  if (json) {
    process.stderr.write(`${formatted}\n`);
    return text;
  }
  return `${formatted}\n${text}`;
}

/** `vp run verify [--stage NAME]... [--json]`, or `vp run verify --log [--json]`, in the app at `root`. */
async function verify(root: string, args: readonly string[]): Promise<Verdict> {
  const options = optionsOf(args);
  if (options.log) {
    return { failed: false, text: await verifyLogText(path.resolve(root), options.json) };
  }
  const run: Run = { options, root: path.resolve(root) };
  const formatted =
    options.format && options.stages.includes("lint") ? formattedLine(formatApp(run.root)) : "";
  const verdict = await verdictOf(run, await runStages(run, options.stages));
  return { ...verdict, text: withFormatted(formatted, verdict.text, options.json) };
}

export { optionsOf, verify };
