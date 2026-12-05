/* What the app's verify log says of each run (scripts/verify-log.ts) and verify's stages (scripts/verify.ts): a budget
 * the build left unweighed is a stage not run, not a failure; and the runs written after a time, such as grade's own
 * after the agent ended, are left out when that time is given. */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, describe, expect, test } from "vite-plus/test";

import { readVerifyLog } from "./verify-log.ts";
import { stagesOf } from "./verify.ts";

const folder = mkdtempSync(path.join(tmpdir(), "eval-verify-log-"));

afterAll(() => {
  rmSync(folder, { force: true, recursive: true });
});

function stage(name: string, ok: boolean): { readonly name: string; readonly ok: boolean } {
  return { name, ok };
}

const brokenBuild = {
  kind: "run",
  ok: false,
  stages: [stage("lint", false), stage("build", false), stage("budget", false)],
  time: "2026-12-05T17:15:31.170Z",
};
const failures = [
  { kind: "failure", rule: "eslint(max-statements)", stage: "lint", time: brokenBuild.time },
  { kind: "failure", rule: null, stage: "build", time: brokenBuild.time },
  { kind: "failure", rule: null, stage: "budget", time: brokenBuild.time },
];
const overBudget = {
  kind: "run",
  ok: false,
  stages: [stage("lint", true), stage("build", true), stage("budget", false)],
  time: "2026-12-05T17:16:51.651Z",
};
const overFailure = { kind: "failure", rule: null, stage: "budget", time: overBudget.time };
const graders = { kind: "run", ok: true, stages: [], time: "2026-12-05T17:18:53.958Z" };

function logOf(lines: readonly unknown[]): string {
  const file = path.join(folder, "basis-verify-log.jsonl");
  writeFileSync(file, lines.map((line) => JSON.stringify(line)).join("\n"));
  return file;
}

describe("verify's stages", () => {
  test("say the budget did not run when the build failed, and failed when the build passed", () => {
    expect(stagesOf(brokenBuild.stages)).toEqual({
      failing: ["lint", "build"],
      notRun: ["budget"],
    });
    expect(stagesOf(overBudget.stages)).toEqual({ failing: ["budget"], notRun: [] });
  });
});

describe("the verify log", () => {
  test("counts a budget the build left unweighed as not run, and one over its limits as failed", () => {
    const log = readVerifyLog(logOf([brokenBuild, ...failures, overBudget, overFailure]));
    expect(log.failing_runs_by_rule).toEqual({
      "eslint(max-statements)": 1,
      "stage:budget": 1,
      "stage:build": 1,
    });
    expect(log.failing_runs_by_stage).toEqual({ budget: 1, build: 1, lint: 1 });
    expect(log.not_run_by_stage).toEqual({ budget: 1 });
  });

  test("leaves out the runs written after the time it is given", () => {
    const file = logOf([brokenBuild, ...failures, overBudget, graders]);
    expect(readVerifyLog(file).runs).toBe(3);
    const untilEnded = readVerifyLog(file, "2026-12-05T17:18:12.733Z");
    expect(untilEnded.runs).toBe(2);
    expect(untilEnded.passed).toBe(0);
  });
});
