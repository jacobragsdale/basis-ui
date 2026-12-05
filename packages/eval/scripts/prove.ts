/* Proves each task's hidden check both ways, on the commit's base app:
 *
 *   node scripts/prove.ts [--task ID]... [--verify] [--commit COMMIT]
 *
 * For each task it copies the base app as a trial does, runs the check on the app as the agent would find it, which
 * must fail, then lays the task's reference/ over the app, regenerates the client from the openapi.json that leaves,
 * and runs the check again, which must pass. `--verify` also runs `vp run verify` on the reference, which a reference
 * is written to pass. The apps are kept under $BASIS_UI_EVALS/prove/COMMIT/ for reading; a run replaces them.
 * `BASIS_EVAL_GATE` gates the checks as it does grade's. */

import { cpSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";

import { copyApp } from "./app-copy.ts";
import { runCheck } from "./check.ts";
import type { CheckResult } from "./check.ts";
import {
  EvalError,
  appEnvironment,
  attempt,
  evalsRoot,
  option,
  readBase,
  run,
  runMain,
  shortCommit,
  taskIds,
  tasksFolder,
} from "./common.ts";

function say(line: string): void {
  process.stdout.write(`${line}\n`);
}

function summary(result: CheckResult): string {
  const failed = result.failed.map(
    (test) => `\n    x ${test.name}: ${test.message.split("\n")[0] ?? ""}`,
  );
  return `${String(result.passed.length)} passed, ${String(result.failed.length)} failed${failed.join("")}${result.output === undefined ? "" : `\n${result.output}`}`;
}

function tasksOf(args: readonly string[]): readonly string[] {
  const named = args.flatMap((arg, index) => (args[index - 1] === "--task" ? [arg] : []));
  for (const task of named) {
    if (!taskIds().includes(task)) {
      throw new EvalError(`ERROR --task takes one of ${taskIds().join(", ")}, not ${task}.`);
    }
  }
  return named.length === 0 ? taskIds() : named;
}

interface Proving {
  readonly task: string;
  readonly app: string;
  readonly folder: string;
  readonly env: NodeJS.ProcessEnv;
  readonly gate: readonly string[];
}

/** A fresh copy of the base app for the task, as a trial makes one. */
function freshApp(task: string, commit: string): Proving {
  const base = readBase(commit);
  const env = appEnvironment(base.pnpmfile);
  const gate = (process.env["BASIS_EVAL_GATE"] ?? "").split(" ").filter((part) => part !== "");
  const folder = path.join(evalsRoot(), "prove", commit, task);
  rmSync(folder, { force: true, recursive: true });
  mkdirSync(folder, { recursive: true });
  const app = path.join(folder, "app");
  copyApp({ app, base: base.app, env, task });
  return { app, env, folder, gate, task };
}

function checkAs(proving: Proving, name: string): CheckResult {
  const { app, env, folder, gate, task } = proving;
  const result = runCheck({ app, env, gate, reportFile: path.join(folder, `${name}.json`), task });
  say(`${task}, ${name}: ${summary(result)}`);
  return result;
}

/** The lines of a `vp run verify` run's output that say what failed. */
function failures(stdout: string): string {
  return stdout
    .split("\n")
    .filter((line) => /^(?:FAIL|ERROR)/u.test(line))
    .join("\n  ");
}

/** `vp run verify` on the reference, and the lines that say what failed. A first run in a fresh install can fail on
 * its own, as the check's can, when Vite optimizes a dependency a test meets for the first time and reloads it with a
 * second copy of React, so a failure is run once more, and the first run's lines are said with the second's verdict. */
function verifyReference(proving: Proving): void {
  const { app, env, gate, task } = proving;
  const verify = (): ReturnType<typeof attempt> =>
    attempt([...gate, "vp", "run", "verify"], { cwd: app, env, quiet: true });
  const first = verify();
  if (first.ok) {
    say(`${task}, reference verify: passed`);
    return;
  }
  const second = verify();
  const verdict = second.ok ? "passed on its second run" : `failed\n  ${failures(second.stdout)}`;
  say(`${task}, reference verify: ${verdict}; the first run failed\n  ${failures(first.stdout)}`);
}

/** Proves one task's check, and says whether it held both ways. */
function proveTask(
  task: string,
  options: { readonly commit: string; readonly verify: boolean },
): boolean {
  const proving = freshApp(task, options.commit);
  const untouched = checkAs(proving, "untouched");
  cpSync(path.join(tasksFolder, task, "reference"), proving.app, { recursive: true });
  run(["vp", "run", "client-pull"], { cwd: proving.app, env: proving.env, quiet: true });
  if (options.verify) {
    verifyReference(proving);
  }
  const reference = checkAs(proving, "reference");
  const held = !untouched.ok && reference.ok;
  say(
    `${task}: ${held ? "the check holds both ways" : "ERROR the check does not hold both ways"}\n`,
  );
  return held;
}

function main(): void {
  const args = process.argv.slice(2);
  const commit = option(args, "commit") ?? shortCommit();
  const verify = args.includes("--verify");
  const failed = tasksOf(args).filter((task) => !proveTask(task, { commit, verify }));
  if (failed.length > 0) {
    throw new EvalError(
      `ERROR the checks of ${failed.join(", ")} do not hold both ways: read the lines above.`,
    );
  }
}

await runMain(main);
