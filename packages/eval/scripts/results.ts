/* The graded trials a report reads: each result.json under the evals folder's trials/, read as far as the report
 * needs it, the latest of each task, model and repeat in a tag. */

import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

import { z } from "zod";

import { evalsRoot, models, readJson, taskIds } from "./common.ts";
import type { Idioms } from "./idioms.ts";

const strings = z.array(z.string()).default([]);
const counts = z.record(z.string(), z.number()).default({});
const named = z.object({ name: z.string() });
const errorShown = z.object({ line: z.string(), times: z.number() });
const verifyFailure = z.object({ rule: z.string().nullable(), stage: z.string() });
const tokensSchema = z.object({
  cache_creation: z.number(),
  cache_read: z.number(),
  input: z.number(),
  output: z.number(),
});

const agentSchema = z.object({
  limit_hit: z.string().nullable(),
  wall_seconds: z.number().nullable(),
});
const changesSchema = z.object({ managed_files_changed: strings, suppressions_added: strings });
const checkSchema = z.object({ failed: z.array(named).default([]), ok: z.boolean() });
/* A check graded again (grade's --recheck) keeps the first grading's check beside the new one, and the commit of the
 * checks that graded it again. */
const firstCheckSchema = checkSchema.optional();
const transcriptSchema = z.object({
  commands: counts,
  cost_usd: z.number().nullable(),
  errors_shown: z.array(errorShown).default([]),
  failing_runs_by_rule: counts,
  library_files_opened: strings,
  skill_files_read: z.number().default(0),
  skills_used: strings,
  tokens: tokensSchema,
  turns: z.number(),
});
const verifySchema = z.object({
  failing_stages: strings,
  failures: z.array(verifyFailure).default([]),
  not_run_stages: z.array(z.string()).optional(),
  ok: z.boolean(),
});
const verifyLogSchema = z.object({ failing_runs_by_rule: counts, found: z.boolean() });
const idiomCount = z.object({ count: z.number(), files: strings });
/* The obsolete React idioms grade counts (idioms.ts). A result graded before they were counted has none, and one whose
 * counts do not read reports as having none, rather than dropping the trial. */
const idiomsObject = z.object({
  classComponent: idiomCount,
  defaultReactImport: idiomCount,
  forwardRef: idiomCount,
  indexKey: idiomCount,
  memo: idiomCount,
  providerElement: idiomCount.extend({ tags: strings }),
  total: z.number(),
  unparsed: strings,
  useCallback: idiomCount,
  useContext: idiomCount,
  useEffectElsewhere: idiomCount,
  useEffectInPages: idiomCount,
  useMemo: idiomCount,
}) satisfies z.ZodType<Idioms>;
const idiomsSchema = z
  .unknown()
  .optional()
  .transform((value) => idiomsObject.safeParse(value).data);

const resultSchema = z.object({
  agent: agentSchema,
  changes: changesSchema,
  check: checkSchema,
  check_commit: z.string().optional(),
  check_first: firstCheckSchema,
  commit: z.string(),
  graded: z.string(),
  idioms: idiomsSchema,
  model: z.string(),
  repeat: z.number().default(1),
  tag: z.string().nullable(),
  task: z.string(),
  transcript: transcriptSchema,
  trial: z.string(),
  verify: verifySchema,
  verify_log: verifyLogSchema,
});

type Result = z.output<typeof resultSchema>;

const thousand = 1000;

function readResult(folder: string): Result | undefined {
  const file = path.join(folder, "result.json");
  return existsSync(file) ? resultSchema.safeParse(readJson(file)).data : undefined;
}

/** A task's place, then its model's, as the tasks and the models are listed. */
function order(result: Result): number {
  return taskIds().indexOf(result.task) * thousand + Object.keys(models).indexOf(result.model);
}

/** Every graded result of the tag (none: the untagged), and of the commit if one is named, the latest of each pair's
 * repeat, a result graded before repeats being the first. */
function results(tag: string | undefined, commit: string | undefined): readonly Result[] {
  const trials = path.join(evalsRoot(), "trials");
  const folders = existsSync(trials) ? readdirSync(trials).toSorted() : [];
  const read = folders.flatMap((name) => readResult(path.join(trials, name)) ?? []);
  const chosen = read.filter(
    (result) => result.tag === (tag ?? null) && (commit === undefined || result.commit === commit),
  );
  const latest = new Map(
    chosen.map((result) => [`${result.task} ${result.model} ${String(result.repeat)}`, result]),
  );
  return [...latest.values()].toSorted(
    (one, other) => order(one) - order(other) || one.repeat - other.repeat,
  );
}

export { readResult, resultSchema, results, thousand };
export type { Result };
