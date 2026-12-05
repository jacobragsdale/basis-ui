/* The framework tasks the preset gives every app, run by Node in the app's root as `node tasks.mjs TASK ARGS`:
 *
 *   vp run sync [--check]      the framework's files (sync.ts)
 *   vp run budget              each route's JavaScript and CSS against its budget, after vp build (budget.ts)
 *   vp run doctor              the desktop's setup (doctor.ts)
 *   vp run dev-stop            stops the vp dev the app recorded running (dev-stop.ts)
 *   vp run verify [--stage NAME] [--json]   every check, one verdict (verify.ts); `check-full`, its former name
 *   vp run review [BRANCH]     a pull request's summary (review.ts)
 *   vp run fixtures [check]    the check of the fixtures in fixtures/, verify's fixtures stage (fixture-files.ts)
 *   vp run fixtures new OPERATION [--status N]   a fixture whose body the schema accepts (fixture-new.ts)
 *   vp run fixtures show NAME [--sum C --by C]   what a fixture's body holds, summed by a group (fixture-show.ts)
 *   vp run new page|table|form NAME --operation ID   a page, its test, its fixture and its route (scaffold.ts)
 *   suppressions               the check of the comments that turn a check off, verify's stage (suppressions.ts)
 *   vp run docs [NAME]         the installed version's docs and catalogue (docs.ts)
 *   vp run upgrade [VERSION]   a new @basis/ui, synced and checked, or --continue one that stopped (upgrade.ts)
 *
 * Every module is imported here, before any task runs, so `vp run upgrade` replacing the package mid-run cannot leave
 * this process loading a module of another version. Every failure is one line that starts with ERROR and ends with
 * the fix. */

import { budgetTask } from "./budget.ts";
import { devStop } from "./dev-stop.ts";
import { docs } from "./docs.ts";
import { doctor } from "./doctor.ts";
import { fixturesTask } from "./fixture-new.ts";
import { review } from "./review.ts";
import { newTask } from "./scaffold.ts";
import { runTask, TaskError } from "./task-error.ts";
import type { Verdict } from "./task-error.ts";
import { suppressionsTask } from "./suppressions.ts";
import { sync } from "./sync.ts";
import { upgrade } from "./upgrade.ts";
import { verify } from "./verify.ts";

/** A task: what it prints when it passes, or, as verify, what it prints either way and whether it failed. A failure
 * thrown as a TaskError prints its lines on stderr, as runTask does. */
type Task = (root: string, args: readonly string[]) => Promise<Verdict | string>;

/** `vp run check-full`, the name `vp run verify` had, which an app's own scripts may still call: it says so, on
 * stderr, so `--json` stays the only line on stdout, and runs verify. */
async function checkFull(root: string, args: readonly string[]): Promise<Verdict> {
  process.stderr.write(
    "vp run check-full is now vp run verify, which it runs: call vp run verify instead.\n",
  );
  return verify(root, args);
}

const tasks: ReadonlyMap<string, Task> = new Map<string, Task>([
  ["budget", budgetTask],
  ["check-full", checkFull],
  ["dev-stop", devStop],
  ["docs", docs],
  ["doctor", doctor],
  ["fixtures", fixturesTask],
  ["new", newTask],
  ["review", review],
  ["suppressions", suppressionsTask],
  ["sync", sync],
  ["upgrade", upgrade],
  ["verify", verify],
]);

const [name = "", ...args] = process.argv.slice(2);
await runTask(`vp run ${name}`, async () => {
  const task = tasks.get(name);
  if (task === undefined) {
    throw new TaskError(
      `ERROR ${name} is no task of @basis/ui's: run one of ${[...tasks.keys()].join(", ")} with vp run.`,
    );
  }
  return task(process.cwd(), args);
});
