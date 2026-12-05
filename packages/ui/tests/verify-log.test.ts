/* `vp run verify`'s log, on a temporary app whose fixtures stage passes or fails: the lines each run appends to its git
 * folder, exactly as the evaluation harness reads them; the summary `--log` prints; nothing written, and nothing failed,
 * outside a git clone or where the log cannot be written; and the count of failing runs `vp run review` adds. */

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { recordCheck, review } from "#preset/review.ts";
import { verify } from "#preset/verify.ts";
import { appendVerifyLog } from "#preset/verify-log.ts";

import { makeApp, record, removeApp, writeIn } from "./fixture-app.ts";

// Each run reads the app's openapi.json and starts git, which a busy runner can make slow.
vi.setConfig({ testTimeout: 60_000 });

/** The environment without git's own variables, which a commit hook sets. */
const environment = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
);

let app = "";

function git(...args: string[]): string {
  return execFileSync(
    "git",
    ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args],
    { cwd: app, encoding: "utf8", env: environment },
  ).trim();
}

/** The log's lines, each parsed. */
function logged(): object[] {
  const file = path.join(app, ".git", "basis-verify-log.jsonl");
  return readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line !== "")
    .map((line): object => {
      const parsed: unknown = JSON.parse(line);
      return typeof parsed === "object" && parsed !== null ? parsed : {};
    });
}

/** The log's lines as text, each a line. */
function loggedText(): string[] {
  return readFileSync(path.join(app, ".git", "basis-verify-log.jsonl"), "utf8").split("\n");
}

/** A run's report with no stage, which passed or failed. */
function report(ok: boolean): Parameters<typeof appendVerifyLog>[1] {
  return { ok, stages: [] };
}

/** Makes the app a clone with a commit on `main` and one on the branch `change`, which is checked out. */
function commitAChange(): void {
  git("init", "--quiet", "--initial-branch=main");
  git("add", "--all");
  git("commit", "--quiet", "-m", "First commit");
  git("switch", "--quiet", "-c", "change");
  writeIn(app, "fixtures/bond.json", record("bond", "GET /bonds/US91282CRF04"));
  git("add", "--all");
  git("commit", "--quiet", "-m", "Bonds");
}

/** A fixture `vp run fixtures check` fails, since openapi.json has no such operation. */
const retired = record("retired", "GET /retired");

beforeEach(() => {
  app = makeApp({ "fixtures/conventions.json": record("conventions", "GET /conventions") });
});

afterEach(() => {
  removeApp(app);
});

describe("vp run verify's log", () => {
  test("appends a run's line, with the time it finished, to the log in the git folder", async () => {
    git("init", "--quiet");
    expect(await verify(app, ["--stage", "fixtures"])).toMatchObject({ failed: false });
    const [passed = {}, ...rest] = logged();
    expect(rest).toHaveLength(0);
    expect(passed).toMatchObject({
      kind: "run",
      ok: true,
      stages: [{ name: "fixtures", ok: true }],
    });
    expect(Reflect.get(passed, "time")).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/u);
  });

  test("appends a line for each failure after its run's, with the run's time", async () => {
    git("init", "--quiet");
    writeIn(app, "fixtures/retired.json", retired);
    expect(await verify(app, ["--stage", "fixtures", "--json"])).toMatchObject({ failed: true });
    const [failed = {}, failure = {}, ...rest] = logged();
    expect(rest).toHaveLength(0);
    expect(failed).toMatchObject({
      kind: "run",
      ok: false,
      stages: [{ name: "fixtures", ok: false }],
    });
    expect(failure).toMatchObject({
      file: "fixtures/retired.json",
      kind: "failure",
      line: null,
      rule: null,
      stage: "fixtures",
    });
    expect(Reflect.get(failure, "time") === Reflect.get(failed, "time")).toBe(true);
    expect(Reflect.get(failure, "message")).toMatch(
      /^operation_id retired is not an operation in openapi\.json/u,
    );
  });

  test("writes each line's keys in the order the harness reads them", async () => {
    git("init", "--quiet");
    writeIn(app, "fixtures/retired.json", retired);
    await verify(app, ["--stage", "fixtures"]);
    const [run = "", failure = ""] = loggedText();
    expect(run).toMatch(
      /^\{"kind":"run","time":"[^"]+","ok":false,"stages":\[\{"name":"fixtures","ok":false,"ms":\d+\}\]\}$/u,
    );
    expect(failure).toMatch(
      /^\{"kind":"failure","time":"[^"]+","stage":"fixtures","rule":null,"file":"fixtures\/retired\.json","line":null,"message":"[^"]+"\}$/u,
    );
  });

  test("--log summarises the runs: each stage and rule, the runs it failed in, the runs and those that passed", async () => {
    git("init", "--quiet");
    await verify(app, ["--stage", "fixtures"]);
    writeIn(app, "fixtures/retired.json", retired);
    await verify(app, ["--stage", "fixtures"]);
    await verify(app, ["--stage", "fixtures"]);
    const gitFolder = path.join(app, ".git");
    expect(await verify(app, ["--log"])).toStrictEqual({
      failed: false,
      text: [
        `vp run verify's log, ${gitFolder}/basis-verify-log.jsonl: 3 runs, 1 passed.`,
        "Failed in, by stage and rule:",
        "2 runs  fixtures  (no rule)",
      ].join("\n"),
    });
    const { text } = await verify(app, ["--log", "--json", "--budget", "/=180,25"]);
    expect(JSON.parse(text)).toStrictEqual({
      failures: [{ rule: null, runs: 2, stage: "fixtures" }],
      passed: 1,
      runs: 3,
    });
    await expect(verify(app, ["--log", "--stage", "lint"])).rejects.toThrow(
      /^ERROR vp run verify --log summarises the runs logged and runs no stage, so it takes no --stage: /u,
    );
  });

  test("keeps no log outside a git clone, and never fails a run for a log it cannot write", async () => {
    expect(await verify(app, ["--stage", "fixtures"])).toMatchObject({ failed: false });
    expect(existsSync(path.join(app, "basis-verify-log.jsonl"))).toBe(false);
    const { text } = await verify(app, ["--log"]);
    expect(text).toMatch(/^vp run verify keeps no log here, /u);
    git("init", "--quiet");
    // A folder where the log would be, which no line can be appended to.
    mkdirSync(path.join(app, ".git", "basis-verify-log.jsonl"));
    expect(await verify(app, ["--stage", "fixtures"])).toMatchObject({ failed: false });
  });
});

describe("vp run review's count of failing runs", () => {
  test("counts the runs that failed after the last pass before HEAD's commit, up to the pass on it", async () => {
    commitAChange();
    await appendVerifyLog(app, report(false), "2000-01-01T00:00:00.000Z");
    await appendVerifyLog(app, report(true), "2000-01-02T00:00:00.000Z");
    await appendVerifyLog(app, report(false), "2000-01-03T00:00:00.000Z");
    await appendVerifyLog(app, report(false), new Date().toISOString());
    expect(await recordCheck(app)).toMatch(/^Recorded for vp run review: /u);
    await appendVerifyLog(app, report(false), "2999-01-01T00:00:00.000Z");
    expect(await review(app, ["main"])).toContain(
      "\n- Failed on the way: 2 runs of `vp run verify` after the last pass before this commit.\n",
    );
  });
});
