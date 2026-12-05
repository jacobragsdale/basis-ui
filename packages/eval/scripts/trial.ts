/* Runs one trial: a headless agent given one task in a fresh copy of the base app.
 *
 *   node scripts/trial.ts --task ID --model haiku|sonnet|opus [--tag TAG] [--turns 150] [--minutes 30]
 *     [--memory 8G] [--commit COMMIT] [--repeat N]
 *
 * It copies the commit's base app to $BASIS_UI_EVALS/trials/STAMP-TASK-MODEL[-TAG][-rN]/app, N being which of a round's
 * repeats of the pair it is, named from the second, lays the task's setup/ over it, makes it a git repo with one
 * commit, and runs `claude -p` there with task.md as the prompt, in a systemd scope of its own with a memory ceiling,
 * saving its stream as transcript.jsonl beside the app and what the trial was, its repeat with it, as trial.json.
 * Past the wall-clock limit the scope, and every process in it, is stopped. `grade` reads what it leaves. */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { runAgent } from "./agent.ts";
import type { AgentJob } from "./agent.ts";
import { copyApp } from "./app-copy.ts";
import {
  EvalError,
  appEnvironment,
  evalsRoot,
  models,
  option,
  readBase,
  runMain,
  shortCommit,
  taskIds,
  tasksFolder,
} from "./common.ts";

const defaults = { memory: "8G", minutes: 30, turns: 150 };
const millisecondsInSecond = 1000;

interface TrialOptions {
  readonly task: string;
  readonly model: string;
  readonly tag: string | undefined;
  readonly commit: string;
  readonly turns: number;
  readonly minutes: number;
  readonly memory: string;
  readonly repeat: number;
}

/** What `trial.json` holds: what was asked, of whom, and how the agent's process ended. */
interface TrialRecord {
  readonly task: string;
  readonly model: string;
  readonly model_id: string;
  readonly tag: string | null;
  readonly repeat: number;
  readonly commit: string;
  readonly app: string;
  readonly prompt: string;
  readonly command: readonly string[];
  readonly limits: { readonly turns: number; readonly minutes: number; readonly memory: string };
  readonly started: string;
  readonly ended?: string;
  readonly wall_seconds?: number;
  readonly exit_code?: number | null;
  readonly signal?: string | null;
  readonly timed_out?: boolean;
}

/** The tools the agent has: reading, editing and the shell, so it can run `vp`, and the project's skills. */
const tools = ["Bash", "Read", "Edit", "Write", "Glob", "Grep", "Skill"];
/** Refused outright, should a version add them to the set above: the web and subagents. */
const refused = ["WebFetch", "WebSearch", "Agent", "Task"];

/** The command line a trial runs, but the prompt, which is passed as its own argument after `-p`. */
function claudeArgs(prompt: string, options: TrialOptions, modelId: string): readonly string[] {
  return [
    "-p",
    prompt,
    "--model",
    modelId,
    "--output-format",
    "stream-json",
    "--verbose",
    "--max-turns",
    String(options.turns),
    "--setting-sources",
    "project,local",
    "--strict-mcp-config",
    "--tools",
    tools.join(","),
    "--disallowedTools",
    refused.join(","),
    "--permission-mode",
    "acceptEdits",
    "--allowedTools",
    "Bash,Skill",
    "--permission-prompts",
    "none",
    "--no-session-persistence",
  ];
}

function numberOption(args: readonly string[], name: string, fallback: number): number {
  const given = option(args, name);
  const value = given === undefined ? fallback : Number(given);
  if (!Number.isFinite(value) || value <= 0) {
    throw new EvalError(`ERROR --${name} takes a positive number, not ${String(given)}.`);
  }
  return value;
}

function optionsOf(args: readonly string[]): TrialOptions {
  const task = option(args, "task");
  const model = option(args, "model");
  if (task === undefined || !taskIds().includes(task)) {
    throw new EvalError(`ERROR --task takes one of ${taskIds().join(", ")}, not ${String(task)}.`);
  }
  if (model === undefined || models[model] === undefined) {
    throw new EvalError(
      `ERROR --model takes one of ${Object.keys(models).join(", ")}, not ${String(model)}.`,
    );
  }
  return {
    commit: option(args, "commit") ?? shortCommit(),
    memory: option(args, "memory") ?? defaults.memory,
    minutes: numberOption(args, "minutes", defaults.minutes),
    model,
    repeat: numberOption(args, "repeat", 1),
    tag: option(args, "tag"),
    task,
    turns: numberOption(args, "turns", defaults.turns),
  };
}

/** A UTC time as `YYYYMMDD-HHMMSS`, which sorts as it reads. */
function stamp(at: Date): string {
  return at
    .toISOString()
    .replaceAll(/[-:]/gu, "")
    .replace("T", "-")
    .slice(0, "YYYYMMDD-HHMMSS".length);
}

/** The agent's environment: the app's, with the pnpmfile that installs the packed packages, and Claude Code's own
 * memory off, so nothing it writes outlives the trial. */
function agentEnvironment(pnpmfile: string): NodeJS.ProcessEnv {
  return { ...appEnvironment(pnpmfile), CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1" };
}

function writeRecord(file: string, record: TrialRecord): TrialRecord {
  writeFileSync(file, `${JSON.stringify(record, undefined, 2)}\n`);
  return record;
}

/** The trial's folder, named for when it started, its task, its model, its tag and, from the second, its repeat. */
function trialFolder(
  options: TrialOptions,
  started: Date,
): { readonly folder: string; readonly name: string } {
  const repeat = options.repeat > 1 ? `r${String(options.repeat)}` : undefined;
  const name = [stamp(started), options.task, options.model, options.tag, repeat]
    .filter((part) => part !== undefined)
    .join("-");
  const folder = path.join(evalsRoot(), "trials", name);
  mkdirSync(folder, { recursive: true });
  return { folder, name };
}

/** What trial.json says before the agent starts. */
function firstRecord(options: TrialOptions, app: string, started: Date): TrialRecord {
  const prompt = readFileSync(path.join(tasksFolder, options.task, "task.md"), "utf8").trim();
  const modelId = models[options.model] ?? options.model;
  const args = claudeArgs(prompt, options, modelId);
  return {
    app,
    command: ["claude", ...args.map((arg) => (arg === prompt ? "<task.md>" : arg))],
    commit: options.commit,
    limits: { memory: options.memory, minutes: options.minutes, turns: options.turns },
    model: options.model,
    model_id: modelId,
    prompt,
    repeat: options.repeat,
    started: started.toISOString(),
    tag: options.tag ?? null,
    task: options.task,
  };
}

/** Lays the trial's app and writes its first record; gives what the agent is to be run with. */
function layTrial(options: TrialOptions): {
  readonly record: TrialRecord;
  readonly job: AgentJob;
  readonly recordFile: string;
} {
  const base = readBase(options.commit);
  const started = new Date();
  const { folder, name } = trialFolder(options, started);
  const app = path.join(folder, "app");
  const env = agentEnvironment(base.pnpmfile);
  copyApp({ app, base: base.app, env, task: options.task });
  const recordFile = path.join(folder, "trial.json");
  const record = writeRecord(recordFile, firstRecord(options, app, started));
  const job: AgentJob = {
    app,
    args: claudeArgs(record.prompt, options, record.model_id),
    env,
    memory: options.memory,
    minutes: options.minutes,
    transcript: path.join(folder, "transcript.jsonl"),
    unit: `basis-eval-${name}`.replaceAll(/[^A-Za-z0-9_.-]/gu, "-"),
  };
  return { job, record, recordFile };
}

/** Runs one trial and returns its folder. */
async function trial(options: TrialOptions): Promise<string> {
  const { job, record, recordFile } = layTrial(options);
  const ended = await runAgent(job);
  const finished = new Date();
  const took = finished.getTime() - new Date(record.started).getTime();
  writeRecord(recordFile, {
    ...record,
    ended: finished.toISOString(),
    exit_code: ended.code,
    signal: ended.signal,
    timed_out: ended.timedOut,
    wall_seconds: Math.round(took / millisecondsInSecond),
  });
  return path.dirname(recordFile);
}

async function main(): Promise<void> {
  const folder = await trial(optionsOf(process.argv.slice(2)));
  process.stdout.write(`${folder}\n`);
}

if (import.meta.main) {
  await runMain(main);
}

export { optionsOf, trial };
export type { TrialOptions, TrialRecord };
