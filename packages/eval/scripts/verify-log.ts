/* The app's verify log, when its @basis/ui writes one: `<git dir>/basis-verify-log.jsonl`, a line for each run of
 * `vp run verify`, `{"kind":"run","time","ok","stages":[{"name","ok","ms"}]}`, and one for each failure it reported,
 * `{"kind":"failure","time","stage","rule","file","line","message"}`. Read defensively: a line of another shape is
 * skipped, and a failure belongs to the run of its time, or else to the last run line before it. A stage that could
 * not run, since a stage it needs failed, as the budget when the build failed, is counted as not run, not as failed,
 * with its failure lines. */

import { existsSync, readFileSync } from "node:fs";

import { z } from "zod";

import { stagesOf } from "./verify.ts";

const stageSchema = z.object({ name: z.string().optional(), ok: z.boolean().optional() });
const runLine = z.object({
  kind: z.literal("run"),
  ok: z.boolean().default(false),
  stages: z.array(stageSchema).default([]),
  time: z.unknown(),
});
const timedLine = z.object({ time: z.string() });
const failureLine = z.object({
  kind: z.literal("failure"),
  rule: z.string().nullable().default(null),
  stage: z.string().default("unknown"),
  time: z.unknown(),
});

interface VerifyLog {
  readonly found: boolean;
  readonly runs: number;
  readonly passed: number;
  /** For each rule, or `stage:NAME` where a failure names no rule, the runs it failed. */
  readonly failing_runs_by_rule: Readonly<Record<string, number>>;
  /** For each stage, the runs it failed. */
  readonly failing_runs_by_stage: Readonly<Record<string, number>>;
  /** For each stage, the runs it could not run in, since a stage it needs failed. */
  readonly not_run_by_stage: Readonly<Record<string, number>>;
}

const none: VerifyLog = {
  failing_runs_by_rule: {},
  failing_runs_by_stage: {},
  not_run_by_stage: {},
  found: false,
  passed: 0,
  runs: 0,
};

function parsed(text: string): readonly unknown[] {
  return text.split("\n").flatMap((line): unknown[] => {
    try {
      return line.trim() === "" ? [] : [JSON.parse(line)];
    } catch {
      return [];
    }
  });
}

/** Each key's runs, counted, most first. */
function counts(pairs: readonly (readonly [string, number])[]): Readonly<Record<string, number>> {
  const runs = new Map<string, Set<number>>();
  for (const [key, run] of pairs) {
    runs.set(key, (runs.get(key) ?? new Set<number>()).add(run));
  }
  const counted = [...runs.entries()].map(([key, set]): [string, number] => [key, set.size]);
  return Object.fromEntries(counted.toSorted(([, one], [, other]) => other - one));
}

/** Each failure as the run it belongs to, by its time, or else by the run line before it. */
function failuresByRun(
  all: readonly unknown[],
): readonly { readonly run: number; readonly failure: z.output<typeof failureLine> }[] {
  const runTimes = all
    .flatMap((line) => runLine.safeParse(line).data ?? [])
    .map((run) => JSON.stringify(run.time));
  let lastRun = -1;
  return all.flatMap((line) => {
    lastRun += runLine.safeParse(line).success ? 1 : 0;
    const failure = failureLine.safeParse(line).data;
    if (failure === undefined) {
      return [];
    }
    const timed = runTimes.indexOf(JSON.stringify(failure.time));
    return [{ failure, run: timed === -1 ? Math.max(lastRun, 0) : timed }];
  });
}

/** Whether a line was written at or before `until`, an ISO time; a line with no time of its own is kept. */
function writtenBy(line: unknown, until: string | undefined): boolean {
  const time = timedLine.safeParse(line).data?.time;
  return until === undefined || time === undefined || Date.parse(time) <= Date.parse(until);
}

/** What the log at `file` says of each run, of those written by `until` when it is given, such as the time a trial's
 * agent ended, so that the runs grade made itself are left out. */
function readVerifyLog(file: string, until?: string): VerifyLog {
  if (!existsSync(file)) {
    return none;
  }
  const all = parsed(readFileSync(file, "utf8")).filter((line) => writtenBy(line, until));
  const runs = all.flatMap((line) => runLine.safeParse(line).data ?? []);
  const notRun = runs.map(
    (run) =>
      new Set(
        stagesOf(
          run.stages.flatMap((stage) =>
            stage.name === undefined ? [] : [{ name: stage.name, ok: stage.ok !== false }],
          ),
        ).notRun,
      ),
  );
  const failures = failuresByRun(all).filter(
    ({ failure, run }) => notRun[run]?.has(failure.stage) !== true,
  );
  const stagesFailed = runs.flatMap((run, index) =>
    run.stages.flatMap((stage) =>
      stage.ok === false && stage.name !== undefined && notRun[index]?.has(stage.name) !== true
        ? [[stage.name, index] as const]
        : [],
    ),
  );
  return {
    failing_runs_by_rule: counts(
      failures.map(({ failure, run }) => [failure.rule ?? `stage:${failure.stage}`, run]),
    ),
    failing_runs_by_stage: counts([
      ...failures.map(({ failure, run }) => [failure.stage, run] as const),
      ...stagesFailed,
    ]),
    found: true,
    not_run_by_stage: counts(
      notRun.flatMap((stages, index) => [...stages].map((stage) => [stage, index] as const)),
    ),
    passed: runs.filter((run) => run.ok).length,
    runs: runs.length,
  };
}

export { readVerifyLog };
export type { VerifyLog };
