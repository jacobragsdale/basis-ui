/* Grades the hidden checks of trials already graded again, with this checkout's checks, without verify, the agent or
 * the diff:
 *
 *   node scripts/grade.ts --recheck --tag TAG [TRIAL_DIR]   or   node scripts/grade.ts --recheck TRIAL_DIR
 *
 * For each trial of the tag that has a result.json, or for TRIAL_DIR alone, it runs the check in the app as grade does,
 * on the base app of the trial's commit, writing its report to check-report-recheck.json; reads the transcript and the
 * verify log again (the log's runs up to the agent's end, so not grade's own), so that what the report counts from
 * them follows this checkout's scripts; and rewrites result.json with the new `check`, the commit of the checks
 * (`check_commit`) and, under `check_first`, the check of the first grading, which a later recheck keeps. Nothing else
 * of the trial changes: not the app, the transcript or the first grading's check-report.json. */

import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

import { z } from "zod";

import { runCheck } from "./check.ts";
import type { CheckResult } from "./check.ts";
import {
  EvalError,
  appEnvironment,
  checkoutIsDirty,
  evalGate,
  evalsRoot,
  option,
  positionals,
  readBase,
  readJson,
  shortCommit,
  writeJson,
} from "./common.ts";
import { readTranscript } from "./transcript.ts";
import type { TranscriptMetrics } from "./transcript.ts";
import { readVerifyLog } from "./verify-log.ts";
import type { VerifyLog } from "./verify-log.ts";

const trialRecord = z.object({
  app: z.string(),
  commit: z.string(),
  ended: z.string().optional(),
  task: z.string(),
});

/** A result.json as recheck reads it: whatever grade wrote, with the check and the first grading's, when kept. */
const gradedSchema = z.looseObject({
  check: z.unknown(),
  check_first: z.unknown().optional(),
  tag: z.string().nullable(),
});

type Graded = z.output<typeof gradedSchema>;

/** The result of grading a trial's check again: the new check, the commit of the checks, and the first grading's
 * check under `check_first`, kept from an earlier recheck; the transcript and the verify log read again, the log kept
 * as it was when it cannot be read up to the agent's end; and the rest as `before` holds it. */
function rechecked(
  before: Graded,
  again: {
    readonly check: CheckResult;
    readonly commit: string;
    readonly transcript: TranscriptMetrics;
    readonly verifyLog: VerifyLog | undefined;
    readonly at: string;
  },
): Record<string, unknown> {
  return {
    ...before,
    check: again.check,
    check_commit: again.commit,
    check_first: before.check_first ?? before.check,
    rechecked: again.at,
    transcript: again.transcript,
    ...(again.verifyLog === undefined ? {} : { verify_log: again.verifyLog }),
  };
}

/** The commit of this checkout's checks, and whether git holds changes to them it has not committed. */
function checksCommit(): string {
  return `${shortCommit()}${checkoutIsDirty() ? " (dirty)" : ""}`;
}

/** Whether a check as result.json holds it passed. */
function passed(check: unknown): boolean {
  return z.object({ ok: z.boolean() }).safeParse(check).data?.ok === true;
}

/** The trial's result.json, or why it is skipped: it has none that reads, or another tag. */
function gradedIn(folder: string, tag: string | undefined): Graded | string {
  const file = path.join(folder, "result.json");
  const before = existsSync(file) ? gradedSchema.safeParse(readJson(file)).data : undefined;
  if (before === undefined) {
    return "skipped, no result.json that reads";
  }
  return tag === undefined || before.tag === tag
    ? before
    : `skipped, tagged ${before.tag ?? "(none)"}`;
}

/** Grades the check of the trial in `folder` again, and says what it did. */
function recheck(folder: string, tag: string | undefined, commit: string): string {
  const before = gradedIn(folder, tag);
  if (typeof before === "string") {
    return `${path.basename(folder)}: ${before}`;
  }
  const record = trialRecord.parse(readJson(path.join(folder, "trial.json")));
  const check = runCheck({
    app: record.app,
    env: appEnvironment(readBase(record.commit).pnpmfile),
    gate: evalGate(),
    reportFile: path.join(folder, "check-report-recheck.json"),
    task: record.task,
  });
  const log = path.join(record.app, ".git", "basis-verify-log.jsonl");
  const result = rechecked(before, {
    at: new Date().toISOString(),
    check,
    commit,
    transcript: readTranscript(path.join(folder, "transcript.jsonl")),
    verifyLog: record.ended === undefined ? undefined : readVerifyLog(log, record.ended),
  });
  writeJson(path.join(folder, "result.json"), result);
  const first = passed(before.check_first ?? before.check);
  return `${path.basename(folder)}: check ${check.ok ? "passed" : "failed"}, first ${first ? "passed" : "failed"}`;
}

/** Grades again the checks of the tag's trials, or of the one in the arguments' folder. */
function recheckAll(args: readonly string[]): void {
  const tag = option(args, "tag");
  const [folder] = positionals(args, ["tag"]);
  if (tag === undefined && folder === undefined) {
    throw new EvalError(
      "ERROR --recheck takes a tag, a trial's folder, or both: node scripts/grade.ts --recheck --tag TAG [TRIAL_DIR].",
    );
  }
  const trials = path.join(evalsRoot(), "trials");
  const folders =
    folder === undefined
      ? readdirSync(trials)
          .toSorted()
          .map((one) => path.join(trials, one))
      : [path.resolve(folder)];
  const commit = checksCommit();
  for (const one of folders) {
    process.stdout.write(`${recheck(one, tag, commit)}\n`);
  }
}

export { recheckAll, rechecked };
