/* Counts the obsolete React idioms of trials already graded, without running verify or the hidden check again:
 *
 *   node scripts/regrade-idioms.ts --tag TAG [TRIAL_DIR]   or   vp run @basis/eval#regrade-idioms -- --tag TAG
 *
 * For each trial of the tag that has a result.json, or for TRIAL_DIR alone, it diffs the app against the trial's first
 * commit, as grade does, counts the idioms the diff adds (idioms.ts), and rewrites the result's `idioms` alone. It is
 * safe beside a round that is still running: it skips a trial with no result.json yet, or one it cannot read, it reads
 * the app's git without taking git's lock, and it writes each result.json whole, through a file renamed over it. */

import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

import { z } from "zod";

import {
  EvalError,
  evalsRoot,
  option,
  positionals,
  readJson,
  run,
  runMain,
  writeJson,
} from "./common.ts";
import { addedLines, appReader, countedFile, everyLine } from "./added-lines.ts";
import { countIdioms } from "./idioms.ts";
import type { Idioms } from "./idioms.ts";

const graded = z.looseObject({ tag: z.string().nullable() });
const trialRecord = z.object({ app: z.string() });

/** Reads the app's git without the lock a refresh of its index takes, so a trial's own git is never held up. */
function git(app: string, ...args: readonly string[]): string {
  return run(["git", "--no-optional-locks", ...args], { cwd: app, quiet: true });
}

/** The idioms the agent left in `app`: the lines its diff against the first commit adds, and every line of a file git
 * does not track. */
function idiomsOfApp(app: string): Idioms {
  const root = git(app, "rev-list", "--max-parents=0", "HEAD").trim().split("\n")[0] ?? "HEAD";
  const diff = git(
    app,
    "diff",
    "--no-color",
    "--no-ext-diff",
    "--src-prefix=a/",
    "--dst-prefix=b/",
    root,
  );
  const read = appReader(app);
  const untracked = git(app, "ls-files", "--others", "--exclude-standard")
    .split("\n")
    .filter((file) => countedFile(file))
    .map((file) => [file, everyLine(read(file) ?? "")] as const);
  return countIdioms(new Map([...addedLines(diff), ...untracked]), read);
}

/** The result.json in `folder`, if it has one that reads; graded trials alone have one. */
function readGraded(folder: string): z.output<typeof graded> | undefined {
  const file = path.join(folder, "result.json");
  try {
    return existsSync(file) ? graded.safeParse(readJson(file)).data : undefined;
  } catch {
    return undefined;
  }
}

/** Why the trial in `folder` is not one to count: it has no result.json that reads yet, or another tag. */
function skipped(
  result: z.output<typeof graded> | undefined,
  tag: string | undefined,
): string | undefined {
  if (result === undefined) {
    return "skipped, no result.json that reads yet";
  }
  return tag === undefined || result.tag === tag
    ? undefined
    : `skipped, tagged ${result.tag ?? "(none)"}`;
}

/** Counts the idioms of the trial in `folder` and writes them into its result.json, saying what it did. */
function regrade(folder: string, tag: string | undefined): string {
  const result = readGraded(folder);
  const why = skipped(result, tag);
  if (result === undefined || why !== undefined) {
    return `${path.basename(folder)}: ${why ?? ""}`;
  }
  const { app } = trialRecord.parse(readJson(path.join(folder, "trial.json")));
  const idioms = idiomsOfApp(app);
  writeJson(path.join(folder, "result.json"), { ...result, idioms });
  const effects = idioms.useEffectInPages.count;
  return `${path.basename(folder)}: ${String(idioms.total - effects)} idioms and ${String(effects)} effects in pages`;
}

function main(): void {
  const args = process.argv.slice(2);
  const tag = option(args, "tag");
  const [folder] = positionals(args, ["tag"]);
  if (tag === undefined && folder === undefined) {
    throw new EvalError(
      "ERROR regrade-idioms takes a tag, a trial's folder, or both: node scripts/regrade-idioms.ts --tag TAG [TRIAL_DIR].",
    );
  }
  const trials = path.join(evalsRoot(), "trials");
  const folders =
    folder === undefined
      ? readdirSync(trials)
          .toSorted()
          .map((one) => path.join(trials, one))
      : [path.resolve(folder)];
  for (const one of folders) {
    process.stdout.write(`${regrade(one, tag)}\n`);
  }
}

await runMain(main);
