/* What `vp run budget` keeps between runs: each route's weight when it last passed, file by file, in
 * `node_modules/.cache/basis-ui/budget.json`, which git ignores, so a route over its budget is told what grew since.
 * Reading a record that is missing or cannot be read gives none, and writing one never fails the task. */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { z } from "zod";

import { passedWeight } from "./budget-options.ts";
import type { PassedWeight, RouteWeight } from "./budget-options.ts";

/** Where the record is, from the app's root. */
const budgetRecordPath = "node_modules/.cache/basis-ui/budget.json";

const passedSchema = z.object({ at: z.string(), files: z.record(z.string(), z.number()) });
const recordSchema = z.object({ passed: z.record(z.string(), passedSchema) });

/** Each route's last pass, by route, in the app at `root`; none when there is no record to read. */
function readPassed(root: string): Readonly<Record<string, PassedWeight>> {
  try {
    const text = readFileSync(path.join(root, budgetRecordPath), "utf8");
    const parsed = recordSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data.passed : {};
  } catch {
    return {};
  }
}

/** Records `passed` as the routes' last passes, beside those of the routes this run did not pass. */
function recordPassed(root: string, passed: readonly RouteWeight[], at = new Date()): void {
  if (passed.length === 0) {
    return;
  }
  const record = {
    passed: {
      ...readPassed(root),
      ...Object.fromEntries(passed.map((weight) => [weight.route, passedWeight(weight, at)])),
    },
  };
  try {
    const file = path.join(root, budgetRecordPath);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, `${JSON.stringify(record)}\n`);
  } catch {
    // Unwritten, the next failure names no change since: never a reason to fail this run.
  }
}

/** The scripts `dist/index.html` loads, which every route loads, by their path in `dist/`. */
function entryScripts(html: string): readonly string[] {
  return [...html.matchAll(/<script\b[^>]*\bsrc="\/?(?<src>[^"]+)"/gu)].flatMap(
    (match) => match.groups?.["src"] ?? [],
  );
}

export { budgetRecordPath, entryScripts, readPassed, recordPassed };
