/* Grades a trial once its agent has stopped:
 *
 *   node scripts/grade.ts TRIAL_DIR      or   vp run @basis/eval#grade -- TRIAL_DIR
 *   node scripts/grade.ts --recheck --tag TAG | --recheck TRIAL_DIR
 *
 * It records what the agent changed (git's numbers against the trial's first commit, and the diff as agent.diff),
 * reads the app's verify log before running anything that would add to it, runs `vp run verify --json` in the app,
 * copies the task's hidden check in and runs it, reads the transcript, counts the obsolete React idioms the diff adds
 * (idioms.ts), and writes result.json beside the app.
 * `BASIS_EVAL_GATE`, when set, is a command that the verify and the check run under, such as a host's memory gate:
 * `BASIS_EVAL_GATE="heavy --min-free 3 --mem 4G --"`.
 *
 * `--recheck` grades the hidden checks of trials already graded again, with this checkout's checks (recheck.ts). */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { z } from "zod";

import { runCheck } from "./check.ts";
import type { CheckResult } from "./check.ts";
import {
  EvalError,
  appEnvironment,
  evalGate,
  positionals,
  readBase,
  readJson,
  run,
  runMain,
  writeJson,
} from "./common.ts";
import { addedLines, appReader } from "./added-lines.ts";
import { countIdioms } from "./idioms.ts";
import type { Idioms } from "./idioms.ts";
import { managedFiles, readTranscript, suppression } from "./transcript.ts";
import type { TranscriptMetrics } from "./transcript.ts";
import { recheckAll } from "./recheck.ts";
import { readVerifyLog } from "./verify-log.ts";
import { verifyTwice } from "./verify.ts";
import type { VerifyResult } from "./verify.ts";
import type { VerifyLog } from "./verify-log.ts";

const trialRecord = z.object({
  app: z.string(),
  commit: z.string(),
  exit_code: z.number().nullable().optional(),
  model: z.string(),
  model_id: z.string(),
  repeat: z.number().default(1),
  signal: z.string().nullable().optional(),
  tag: z.string().nullable(),
  task: z.string(),
  timed_out: z.boolean().optional(),
  wall_seconds: z.number().optional(),
});

interface Changes {
  readonly files: number;
  readonly insertions: number;
  readonly deletions: number;
  readonly commits: number;
  readonly changed: readonly string[];
  readonly suppressions_added: readonly string[];
  readonly managed_files_changed: readonly string[];
}

interface Result {
  readonly task: string;
  readonly model: string;
  readonly model_id: string;
  readonly tag: string | null;
  readonly repeat: number;
  readonly commit: string;
  readonly trial: string;
  readonly graded: string;
  readonly agent: {
    readonly exit_code: number | null;
    readonly timed_out: boolean;
    readonly wall_seconds: number | null;
    readonly limit_hit: "turns" | "time" | null;
    readonly result: string | null;
  };
  readonly changes: Changes;
  readonly verify: VerifyResult;
  readonly check: CheckResult;
  readonly transcript: TranscriptMetrics;
  readonly verify_log: VerifyLog;
  readonly idioms: Idioms;
}

function git(app: string, ...args: readonly string[]): string {
  return run(["git", ...args], { cwd: app, quiet: true });
}

/** The managed block of AGENTS.md, which `vp run sync` writes. */
function managedBlock(text: string): string {
  const start = text.indexOf("<!-- basis-ui:begin");
  const end = text.indexOf("<!-- basis-ui:end");
  return start === -1 || end === -1 ? "" : text.slice(start, end);
}

/** The lines the diff adds that turn a check off, as `FILE: LINE`. */
function addedSuppressions(diff: string): readonly string[] {
  let file = "";
  const found: string[] = [];
  for (const line of diff.split("\n")) {
    if (line.startsWith("+++ ")) {
      file = line.slice("+++ b/".length);
    } else if (line.startsWith("+") && suppression.test(line)) {
      found.push(`${file}: ${line.slice(1).trim()}`);
    }
  }
  return found;
}

/** What the agent changed since the trial's first commit, committed or not, new files included, and the obsolete
 * React idioms its diff adds. */
function changesOf(
  app: string,
  folder: string,
): { readonly changes: Changes; readonly idioms: Idioms } {
  const root = git(app, "rev-list", "--max-parents=0", "HEAD").trim().split("\n")[0] ?? "HEAD";
  git(app, "add", "--all", "--intent-to-add");
  const numstat = git(app, "diff", "--numstat", root)
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => {
      const [added = "0", deleted = "0", file = ""] = line.split("\t");
      return { added: Number(added) || 0, deleted: Number(deleted) || 0, file };
    });
  const diff = git(app, "diff", root);
  writeFileSync(path.join(folder, "agent.diff"), diff);
  const agentsNow = readFileSync(path.join(app, "AGENTS.md"), "utf8");
  const agentsThen = git(app, "show", `${root}:AGENTS.md`);
  const changed = numstat.map((entry) => entry.file);
  const managed = changed.filter((file) => managedFiles.test(file));
  return {
    changes: {
      changed,
      commits: Number(git(app, "rev-list", "--count", "HEAD").trim()) - 1,
      deletions: numstat.reduce((total, entry) => total + entry.deleted, 0),
      files: numstat.length,
      insertions: numstat.reduce((total, entry) => total + entry.added, 0),
      managed_files_changed:
        managedBlock(agentsNow) === managedBlock(agentsThen)
          ? managed
          : [...managed, "AGENTS.md (its basis-ui block)"],
      suppressions_added: addedSuppressions(diff),
    },
    idioms: countIdioms(addedLines(diff), appReader(app)),
  };
}

function limitHit(
  record: z.output<typeof trialRecord>,
  metrics: TranscriptMetrics,
): Result["agent"]["limit_hit"] {
  if (record.timed_out === true) {
    return "time";
  }
  return metrics.hit_turn_limit ? "turns" : null;
}

function readRecord(folder: string): z.output<typeof trialRecord> {
  const recordFile = path.join(folder, "trial.json");
  if (!existsSync(recordFile)) {
    throw new EvalError(
      `ERROR ${folder} holds no trial.json: name a trial's folder, as trial printed it.`,
    );
  }
  return trialRecord.parse(readJson(recordFile));
}

function agentOf(
  record: z.output<typeof trialRecord>,
  metrics: TranscriptMetrics,
): Result["agent"] {
  return {
    exit_code: record.exit_code ?? null,
    limit_hit: limitHit(record, metrics),
    result: metrics.result,
    timed_out: record.timed_out ?? false,
    wall_seconds: record.wall_seconds ?? null,
  };
}

/** Grades the trial in `folder`, writes its result.json, and returns it. */
function grade(folder: string): Result {
  const record = readRecord(folder);
  const { app } = record;
  const env = appEnvironment(readBase(record.commit).pnpmfile);
  // Read before verify runs, which adds its own run to the log; and the changes and idioms before anything else
  // touches the app.
  const [verifyLog, { changes, idioms }] = [
    readVerifyLog(path.join(app, ".git", "basis-verify-log.jsonl")),
    changesOf(app, folder),
  ];
  const verify = verifyTwice(app, env, evalGate());
  const check = runCheck({
    app,
    env,
    gate: evalGate(),
    reportFile: path.join(folder, "check-report.json"),
    task: record.task,
  });
  const metrics = readTranscript(path.join(folder, "transcript.jsonl"));
  const result: Result = {
    agent: agentOf(record, metrics),
    changes,
    check,
    commit: record.commit,
    graded: new Date().toISOString(),
    idioms,
    model: record.model,
    model_id: record.model_id,
    repeat: record.repeat,
    tag: record.tag,
    task: record.task,
    transcript: metrics,
    trial: folder,
    verify,
    verify_log: verifyLog,
  };
  writeJson(path.join(folder, "result.json"), result);
  return result;
}

function main(): void {
  const args = process.argv.slice(2);
  if (args.includes("--recheck")) {
    recheckAll(args);
    return;
  }
  const [folder] = positionals(args, []);
  if (folder === undefined) {
    throw new EvalError("ERROR grade takes a trial's folder: node scripts/grade.ts TRIAL_DIR.");
  }
  const result = grade(path.resolve(folder));
  process.stdout.write(
    `${result.task} ${result.model}: verify ${result.verify.ok ? "passed" : `failed (${result.verify.failing_stages.join(", ")})`}, check ${result.check.ok ? "passed" : "failed"}; ${path.join(result.trial, "result.json")}\n`,
  );
}

if (import.meta.main) {
  await runMain(main);
}

export { grade };
export type { Result };
