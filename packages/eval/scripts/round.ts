/* Runs a round: a trial, then its grade, for each task and model.
 *
 *   node scripts/round.ts [--models haiku,sonnet,opus] [--tasks all|ID,ID] [--tag TAG] [--concurrency 1]
 *     [--commit COMMIT] [--turns 150] [--minutes 30] [--repeat 1]
 *
 * One pair at a time unless --concurrency says otherwise, each trial and grade in a process of its own, a pair that
 * fails reported and passed over. --repeat N runs each pair N times, each repeat a trial of its own that trial.json
 * and result.json number from 1. It is safe to run again: a repeat that has a result.json for the same tag and commit
 * is skipped, and a trial whose agent finished but was never graded is graded rather than run again. One line a
 * repeat says how it went. */

import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

import { z } from "zod";

import {
  EvalError,
  evalsRoot,
  evalPackage,
  models,
  option,
  readJson,
  runMain,
  shortCommit,
  taskIds,
} from "./common.ts";
import { readResult } from "./results.ts";

const recordSchema = z.object({
  commit: z.string(),
  ended: z.string().optional(),
  model: z.string(),
  repeat: z.number().default(1),
  tag: z.string().nullable(),
  task: z.string(),
});

const secondsInMinute = 60;

interface Pair {
  readonly task: string;
  readonly model: string;
  readonly repeat: number;
}

interface RoundOptions {
  readonly commit: string;
  readonly tag: string | undefined;
  readonly passOn: readonly string[];
}

interface Made {
  readonly folder: string;
  readonly ended: boolean;
  readonly graded: boolean;
}

/** The trial in `folder`, if it is the pair's repeat in this round's tag and commit. */
function madeFor(folder: string, pair: Pair, options: RoundOptions): Made | undefined {
  const file = path.join(folder, "trial.json");
  const record = existsSync(file) ? recordSchema.safeParse(readJson(file)).data : undefined;
  const same =
    record !== undefined &&
    record.task === pair.task &&
    record.model === pair.model &&
    record.repeat === pair.repeat &&
    record.commit === options.commit &&
    record.tag === (options.tag ?? null);
  if (!same) {
    return undefined;
  }
  return {
    ended: record.ended !== undefined,
    folder,
    graded: existsSync(path.join(folder, "result.json")),
  };
}

/** A trial already made for the pair, in this round's tag and commit: a graded one first, else one whose agent ended. */
function existing(pair: Pair, options: RoundOptions): Made | undefined {
  const trials = path.join(evalsRoot(), "trials");
  const names = existsSync(trials) ? readdirSync(trials).toSorted().toReversed() : [];
  const found = names.flatMap((name) => madeFor(path.join(trials, name), pair, options) ?? []);
  return found.find((trial) => trial.graded) ?? found.find((trial) => trial.ended);
}

/** A text's last line. */
function lastOf(text: string): string {
  return text.trim().split("\n").at(-1) ?? "";
}

/** Runs a script of this package in its own process, and gives what it printed last on stdout. */
async function script(
  name: string,
  args: readonly string[],
): Promise<{ readonly ok: boolean; readonly last: string; readonly error: string }> {
  const child = spawn("node", [path.join(evalPackage, "scripts", `${name}.ts`), ...args], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  let out = "";
  let error = "";
  child.stdout.on("data", (chunk: Buffer) => {
    out += chunk.toString();
  });
  child.stderr.on("data", (chunk: Buffer) => {
    error += chunk.toString();
  });
  const closed: unknown = await once(child, "close");
  const [code] = z.tuple([z.number().nullable()]).rest(z.unknown()).parse(closed);
  return { error: lastOf(error), last: lastOf(out), ok: code === 0 };
}

function describe(folder: string): string {
  const read = readResult(folder);
  if (read === undefined) {
    return `graded, but its result.json does not read: ${folder}`;
  }
  const { agent, check, transcript, verify } = read;
  const minutes =
    agent.wall_seconds === null ? "?" : (agent.wall_seconds / secondsInMinute).toFixed(1);
  const cost = transcript.cost_usd === null ? "?" : `$${transcript.cost_usd.toFixed(2)}`;
  const verified = verify.ok ? "verify ok" : `verify FAIL (${verify.failing_stages.join(", ")})`;
  const limit = agent.limit_hit === null ? "" : `, hit the ${agent.limit_hit} limit`;
  return `${verified}, check ${check.ok ? "ok" : "FAIL"}, ${String(transcript.turns)} turns, ${cost}, ${minutes} min${limit}`;
}

/** Runs the pair's trial, and gives its folder, or the ERROR it ended on. */
async function runTrial(
  pair: Pair,
  options: RoundOptions,
): Promise<{ readonly folder?: string; readonly error: string }> {
  const tag = options.tag === undefined ? [] : ["--tag", options.tag];
  const args = [
    "--task",
    pair.task,
    "--model",
    pair.model,
    "--commit",
    options.commit,
    "--repeat",
    String(pair.repeat),
    ...tag,
    ...options.passOn,
  ];
  const ran = await script("trial", args);
  return ran.ok ? { error: "", folder: ran.last } : { error: ran.error };
}

/** Runs and grades one pair, or grades or skips what is there, and says how it went. */
async function runPair(pair: Pair, options: RoundOptions): Promise<string> {
  const there = existing(pair, options);
  if (there?.graded === true) {
    return `skipped, graded already: ${describe(there.folder)}`;
  }
  const trial =
    there === undefined ? await runTrial(pair, options) : { error: "", folder: there.folder };
  if (trial.folder === undefined) {
    return `the trial failed: ${trial.error}`;
  }
  const graded = await script("grade", [trial.folder]);
  return graded.ok ? describe(trial.folder) : `the grade failed: ${graded.error} (${trial.folder})`;
}

function listOption(
  args: readonly string[],
  name: string,
  all: readonly string[],
): readonly string[] {
  const given = option(args, name);
  const chosen =
    given === undefined || given === "all" ? all : given.split(",").map((item) => item.trim());
  const unknown = chosen.filter((item) => !all.includes(item));
  if (unknown.length > 0) {
    throw new EvalError(
      `ERROR --${name} takes all or some of ${all.join(",")}, not ${unknown.join(",")}.`,
    );
  }
  return chosen;
}

function optionsOf(args: readonly string[]): RoundOptions {
  const passOn = ["turns", "minutes", "memory"].flatMap((name) => {
    const value = option(args, name);
    return value === undefined ? [] : [`--${name}`, value];
  });
  return { commit: option(args, "commit") ?? shortCommit(), passOn, tag: option(args, "tag") };
}

/** Each repeat's number, from 1 to --repeat's, 1 by default. */
function repeatsOf(args: readonly string[]): readonly number[] {
  const given = option(args, "repeat");
  const count = Number(given ?? "1");
  if (!Number.isInteger(count) || count < 1) {
    throw new EvalError(`ERROR --repeat takes a whole number of 1 or more, not ${String(given)}.`);
  }
  return Array.from({ length: count }, (_unused, index) => index + 1);
}

/** Runs the pairs, `concurrency` at a time, saying how each went as it ends. */
async function runPairs(
  pairs: readonly Pair[],
  options: RoundOptions,
  concurrency: number,
): Promise<void> {
  const queue = pairs.map((pair, index) => ({ index, pair }));
  const worker = async (): Promise<void> => {
    const job = queue.shift();
    if (job === undefined) {
      return;
    }
    const said = await runPair(job.pair, options);
    const place = `[${String(job.index + 1)}/${String(pairs.length)}]`;
    const repeat = job.pair.repeat > 1 ? ` #${String(job.pair.repeat)}` : "";
    process.stdout.write(`${place} ${job.pair.task} ${job.pair.model}${repeat}: ${said}\n`);
    await worker();
  };
  const workers = Array.from({ length: Math.min(concurrency, pairs.length) }, async () => worker());
  await Promise.all(workers);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const chosenModels = listOption(args, "models", Object.keys(models));
  const tasks = listOption(args, "tasks", taskIds());
  const concurrency = Math.max(1, Number(option(args, "concurrency") ?? "1") || 1);
  const repeats = repeatsOf(args);
  const pairs = chosenModels.flatMap((model) =>
    tasks.flatMap((task) => repeats.map((repeat) => ({ model, repeat, task }))),
  );
  await runPairs(pairs, optionsOf(args), concurrency);
}

await runMain(main);
