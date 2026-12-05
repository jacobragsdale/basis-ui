/* A task's hidden check, run in an app: its check/ folder, with the helpers every check shares, copied into
 * src/__eval__/, run there by the app's own `vp test` in Chromium with Vitest's JSON report, then removed, so the app
 * is left as it was. */

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";

import { z } from "zod";

import { attempt, tasksFolder } from "./common.ts";

/** Where the check goes in the app, and the file the helpers are in. */
const checkFolder = path.join("src", "__eval__");
const helpers = path.join(tasksFolder, "check-helpers.ts");

const testSchema = z.object({
  failureMessages: z.array(z.string()).default([]),
  fullName: z.string().default(""),
  status: z.string().default("failed"),
});
const suiteSchema = z.object({
  assertionResults: z.array(testSchema).default([]),
  message: z.string().default(""),
  name: z.string().default(""),
  status: z.string().default("failed"),
});
const reportSchema = z.object({ testResults: z.array(suiteSchema).default([]) });

interface Failure {
  readonly name: string;
  readonly message: string;
}

interface CheckResult {
  readonly ok: boolean;
  readonly passed: readonly string[];
  readonly failed: readonly Failure[];
  /** What the run printed last, when it gave no report to read. */
  readonly output?: string;
  /** 2 when the first run failed and the check ran again. */
  readonly runs?: number;
}

/** The first lines of a failure, enough to say why. */
function firstLines(message: string): string {
  const shown = 6;
  return message.split("\n").slice(0, shown).join("\n");
}

/** A suite's failures: each failed test's, or the suite's own when it failed before any test ran. */
function failuresOf(suite: z.output<typeof suiteSchema>): readonly Failure[] {
  const failed = suite.assertionResults
    .filter((test) => test.status !== "passed")
    .map((test) => ({ message: firstLines(test.failureMessages.join("\n")), name: test.fullName }));
  const broken = suite.assertionResults.length === 0 && suite.status !== "passed";
  return broken
    ? [{ message: firstLines(suite.message), name: path.basename(suite.name) }]
    : failed;
}

function resultOf(file: string, printed: string): CheckResult {
  if (!existsSync(file)) {
    const tail = -40;
    const output = printed.split("\n").slice(tail).join("\n");
    return { failed: [{ message: "", name: "the check ran" }], ok: false, output, passed: [] };
  }
  const read = reportSchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
  const suites = read.data?.testResults ?? [];
  const passed = suites.flatMap((suite) =>
    suite.assertionResults.filter((test) => test.status === "passed").map((test) => test.fullName),
  );
  const failed = suites.flatMap((suite) => failuresOf(suite));
  return { failed, ok: failed.length === 0 && passed.length > 0, passed };
}

interface CheckRun {
  readonly app: string;
  readonly task: string;
  readonly env: NodeJS.ProcessEnv;
  readonly reportFile: string;
  readonly gate?: readonly string[];
}

/** One run of the check already copied into the app. */
function runOnce(options: CheckRun): CheckResult {
  rmSync(options.reportFile, { force: true });
  const command = [
    ...(options.gate ?? []),
    "vp",
    "test",
    "run",
    "--reporter=json",
    `--outputFile=${options.reportFile}`,
    checkFolder,
  ];
  const ran = attempt(command, { cwd: options.app, env: options.env, quiet: true });
  return resultOf(options.reportFile, `${ran.stdout}\n${ran.stderr}`);
}

/** Runs `task`'s check in `app`, its report written to `reportFile`. A first run in a fresh install can fail on its
 * own, when Vite optimizes a dependency it meets for the first time, such as msw's, and reloads the page under the
 * tests, so a failure is run once more, and the second run's verdict is the check's. */
function runCheck(options: CheckRun): CheckResult {
  const into = path.join(options.app, checkFolder);
  rmSync(into, { force: true, recursive: true });
  mkdirSync(into, { recursive: true });
  cpSync(path.join(tasksFolder, options.task, "check"), into, { recursive: true });
  cpSync(helpers, path.join(into, "check-helpers.ts"));
  const first = runOnce(options);
  const result = first.ok ? first : { ...runOnce(options), runs: 2 };
  rmSync(into, { force: true, recursive: true });
  return result;
}

export { checkFolder, runCheck };
export type { CheckResult };
