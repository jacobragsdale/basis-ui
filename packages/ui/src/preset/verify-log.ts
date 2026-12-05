/* `vp run verify`'s log: what each run found, so the checks that cost an agent repeated runs can be counted. Each run
 * appends to `basis-verify-log.jsonl` in the app's git folder, as `git rev-parse --git-dir` names it, never
 * committed, one JSON object a line:
 *
 *   {"kind":"run","time":"2026-12-04T14:30:00.000Z","ok":false,"stages":[{"name":"lint","ok":false,"ms":1400}]}
 *   {"kind":"failure","time":"2026-12-04T14:30:00.000Z","stage":"lint","rule":"eslint(no-debugger)","file":"src/a.ts","line":2,"message":"..."}
 *
 * a run's line, then a line for each failure, with the run's time. An app outside a git clone keeps no log. Writing it
 * never fails a run: a log that cannot be written is left unwritten. `vp run verify --log` summarises it, and
 * `vp run review` counts the runs that failed before the change passed. */

import { appendFile, readFile } from "node:fs/promises";
import path from "node:path";

import { z } from "zod";

import { git } from "./git.ts";
import { stageNames } from "./verify-report.ts";
import type { VerifyReport } from "./verify-report.ts";

/** The log's name in the git folder. */
const logName = "basis-verify-log.jsonl";

/** The keys of a run's line, and of each stage in it, in the order the line holds them. */
const runKeys = ["kind", "time", "name", "ok", "ms", "stages"];
/** The keys of a failure's line, in the order it holds them. */
const failureKeys = ["kind", "time", "stage", "rule", "file", "line", "message"];

/** The log of the app at `root`, or `undefined` when it is in no git clone. */
function logFile(root: string): string | undefined {
  const folder = git(root, ["rev-parse", "--git-dir"]);
  return folder === undefined || folder === ""
    ? undefined
    : path.join(path.resolve(root, folder), logName);
}

/** The lines a run whose report is `report`, finished at `time`, appends: its own, then one for each failure. */
function logLines(report: VerifyReport, time: string): string {
  const run = {
    kind: "run",
    ok: report.ok,
    stages: report.stages.map(({ ms, name, ok }) => ({ ms, name, ok })),
    time,
  };
  const failures = report.stages.flatMap(({ errors, name }) =>
    errors.map(({ file, line, message, rule }) => ({
      file,
      kind: "failure",
      line,
      message,
      rule,
      stage: name,
      time,
    })),
  );
  return [
    JSON.stringify(run, runKeys),
    ...failures.map((failure) => JSON.stringify(failure, failureKeys)),
  ]
    .map((line) => `${line}\n`)
    .join("");
}

/** Appends a run's lines to the log of the app at `root`, if it is in a git clone. Never fails: a log that cannot be
 * written is left as it was. */
async function appendVerifyLog(
  root: string,
  report: VerifyReport,
  time = new Date().toISOString(),
): Promise<void> {
  try {
    const file = logFile(root);
    if (file !== undefined) {
      await appendFile(file, logLines(report, time));
    }
  } catch {
    // A log that cannot be written, such as one on a read-only disk, costs the run nothing.
  }
}

const runLineSchema = z.object({
  kind: z.literal("run"),
  ok: z.boolean(),
  time: z.string(),
});

const failureLineSchema = z.object({
  kind: z.literal("failure"),
  rule: z.string().nullable(),
  stage: z.string(),
  time: z.string(),
});

/** What the log holds: each run's time and verdict, and each failure's stage, rule and run. */
interface VerifyLog {
  readonly runs: readonly z.infer<typeof runLineSchema>[];
  readonly failures: readonly z.infer<typeof failureLineSchema>[];
}

/** A line of the log, read, or `undefined` for one that is not JSON. */
function parsedLine(line: string): unknown {
  try {
    const parsed: unknown = JSON.parse(line);
    return parsed;
  } catch {
    return undefined;
  }
}

/** The log of the app at `root`, with its path, or `undefined` for its path when it is in no git clone. A line that
 * cannot be read, as one a crash cut short, is left out. */
async function readVerifyLog(
  root: string,
): Promise<{ readonly file?: string; readonly log: VerifyLog }> {
  const file = logFile(root);
  const text = file === undefined ? "" : await readFile(file, "utf8").catch(() => "");
  const lines = text.split("\n").map((line) => parsedLine(line));
  const log = {
    failures: lines.flatMap((line) => {
      const parsed = failureLineSchema.safeParse(line);
      return parsed.success ? [parsed.data] : [];
    }),
    runs: lines.flatMap((line) => {
      const parsed = runLineSchema.safeParse(line);
      return parsed.success ? [parsed.data] : [];
    }),
  };
  return file === undefined ? { log } : { file, log };
}

/** A stage and rule the log's failures name, and how many runs it failed in. */
interface LoggedFailure {
  readonly stage: string;
  readonly rule: string | null;
  readonly runs: number;
}

/** What `vp run verify --log --json` prints, on one line: the runs logged, how many passed, and each stage and rule
 * that failed, with the number of runs it failed in, most first. */
interface VerifyLogSummary {
  readonly runs: number;
  readonly passed: number;
  readonly failures: readonly LoggedFailure[];
}

/** The order a stage runs in, for a summary's ties; a stage no longer run comes last. */
function stageOrder(stage: string): number {
  const index = (stageNames as readonly string[]).indexOf(stage);
  return index === -1 ? stageNames.length : index;
}

/** The log, summarised. */
function summaryOf({ failures, runs }: VerifyLog): VerifyLogSummary {
  const byRule = new Map<string, { stage: string; rule: string | null; times: Set<string> }>();
  for (const { rule, stage, time } of failures) {
    const key = JSON.stringify([stage, rule]);
    const held = byRule.get(key) ?? { rule, stage, times: new Set<string>() };
    held.times.add(time);
    byRule.set(key, held);
  }
  const counted = [...byRule.values()]
    .map(({ rule, stage, times }) => ({ rule, runs: times.size, stage }))
    .toSorted(
      (one, other) =>
        other.runs - one.runs ||
        stageOrder(one.stage) - stageOrder(other.stage) ||
        (one.rule ?? "").localeCompare(other.rule ?? ""),
    );
  return { failures: counted, passed: runs.filter(({ ok }) => ok).length, runs: runs.length };
}

/** "1 run" or "2 runs". */
function runsText(count: number): string {
  return `${String(count)} run${count === 1 ? "" : "s"}`;
}

/** The summary a person reads: the runs and how many passed, then a row for each stage and rule that failed. */
function summaryText(summary: VerifyLogSummary, file: string | undefined): string {
  if (file === undefined) {
    return "vp run verify keeps no log here, since this folder is in no git clone: its runs are logged in a clone's git folder.";
  }
  const head = `vp run verify's log, ${file}: ${runsText(summary.runs)}, ${String(summary.passed)} passed.`;
  if (summary.failures.length === 0) {
    return head;
  }
  const stageWidth = Math.max("Stage".length, ...summary.failures.map(({ stage }) => stage.length));
  const countWidth = Math.max(...summary.failures.map(({ runs }) => runsText(runs).length));
  const rows = summary.failures.map(
    ({ rule, runs, stage }) =>
      `${runsText(runs).padStart(countWidth)}  ${stage.padEnd(stageWidth)}  ${rule ?? "(no rule)"}`,
  );
  return [head, "Failed in, by stage and rule:", ...rows].join("\n");
}

/** What `vp run verify --log` prints: the log's summary, as text or, with `json`, one line of JSON. */
async function verifyLogText(root: string, json: boolean): Promise<string> {
  const { file, log } = await readVerifyLog(root);
  const summary = summaryOf(log);
  return json ? JSON.stringify(summary) : summaryText(summary, file);
}

/** An ISO-8601 time as milliseconds since the epoch, so times with different offsets compare. */
function at(time: string): number {
  return new Date(time).getTime();
}

/** How many runs failed, by the log of the app at `root`, after the last that passed before `before` and up to
 * `until`, both ISO-8601 times; or `undefined` when there is no log. All the failing runs up to `until` count when
 * none passed before `before`. */
async function failingRunsSince(
  root: string,
  { before, until }: { readonly before: string; readonly until: string },
): Promise<number | undefined> {
  const { file, log } = await readVerifyLog(root);
  if (file === undefined || log.runs.length === 0) {
    return undefined;
  }
  const passed = log.runs
    .filter(({ ok, time }) => ok && at(time) < at(before))
    .map(({ time }) => at(time));
  const since = Math.max(Number.NEGATIVE_INFINITY, ...passed);
  return log.runs.filter(({ ok, time }) => !ok && at(time) > since && at(time) <= at(until)).length;
}

export { appendVerifyLog, failingRunsSince, logLines, verifyLogText };
export type { VerifyLogSummary };
