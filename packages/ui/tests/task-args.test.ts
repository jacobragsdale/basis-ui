/* Every task reads its arguments one way (src/preset/task-args.ts): a value after the flag or after `=`, one ERROR line
 * for a flag it does not take, and `--help` anywhere. Run through the tasks' scripts as an app runs them, once each. */

import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, describe, expect, test } from "vite-plus/test";

import { readArgs } from "#preset/task-args.ts";
import type { TaskSpec } from "#preset/task-args.ts";
import { TaskError } from "#preset/task-error.ts";

const spec: TaskSpec = {
  flags: {
    json: {},
    stage: { value: true },
    status: { missing: "ERROR --status takes a status.", value: true },
  },
  most: 1,
  task: "vp run thing",
  usage: "run vp run thing NAME, with --stage NAME, --status N and --json",
};

/** What reading `args` throws, as the line a task prints, and whether it is `--help`'s text. */
function thrown(args: readonly string[]): { readonly line: string; readonly help: boolean } {
  try {
    readArgs(args, spec);
  } catch (error) {
    if (error instanceof TaskError) {
      return { help: error.help, line: error.message };
    }
    throw error;
  }
  throw new Error(`reading ${args.join(" ")} threw nothing`);
}

describe(readArgs, () => {
  test("takes a value after the flag or after =, in the order given, and the words left", () => {
    const read = readArgs(["--stage", "lint", "app", "--stage=types", "--json"], spec);
    expect(read.flags).toStrictEqual([
      { flag: "stage", value: "lint" },
      { flag: "stage", value: "types" },
      { flag: "json" },
    ]);
    expect(read.values("stage")).toStrictEqual(["lint", "types"]);
    expect([read.has("json"), read.has("status")]).toStrictEqual([true, false]);
    expect(read.positionals).toStrictEqual(["app"]);
  });

  test.each([
    [
      ["--fast"],
      "ERROR vp run thing takes no --fast: run vp run thing NAME, with --stage NAME, --status N and --json.",
    ],
    [
      ["-f"],
      "ERROR vp run thing takes no -f: run vp run thing NAME, with --stage NAME, --status N and --json.",
    ],
    [
      ["--json=yes"],
      "ERROR vp run thing takes no --json yes: run vp run thing NAME, with --stage NAME, --status N and --json.",
    ],
    [
      ["--stage"],
      "ERROR vp run thing takes no --stage: run vp run thing NAME, with --stage NAME, --status N and --json.",
    ],
    [
      ["--stage", "--json"],
      "ERROR vp run thing takes no --stage: run vp run thing NAME, with --stage NAME, --status N and --json.",
    ],
    [
      ["--stage="],
      "ERROR vp run thing takes no --stage: run vp run thing NAME, with --stage NAME, --status N and --json.",
    ],
    [["--status", "-1"], "ERROR --status takes a status."],
    [
      ["one", "two"],
      "ERROR vp run thing takes no two: run vp run thing NAME, with --stage NAME, --status N and --json.",
    ],
  ])("refuses %j with one line that says how to run the task", (args, line) => {
    expect(thrown(args)).toStrictEqual({ help: false, line });
  });

  test("prints how to run the task for --help or -h, wherever it is and whatever else is wrong", () => {
    const help = {
      help: true,
      line: "Run vp run thing NAME, with --stage NAME, --status N and --json.",
    };
    expect(thrown(["--help"])).toStrictEqual(help);
    expect(thrown(["one", "two", "--fast", "-h"])).toStrictEqual(help);
  });
});

describe("the tasks' scripts", () => {
  const preset = fileURLToPath(new URL("../src/preset/", import.meta.url));
  const app = mkdtempSync(path.join(tmpdir(), "basis-ui-task-args-"));
  writeFileSync(path.join(app, "package.json"), JSON.stringify({ name: "app" }));

  afterAll(() => {
    rmSync(app, { force: true, recursive: true });
  });

  /** `node SCRIPT ARGS` in an app with nothing installed, as the preset's tasks run. */
  function run(
    script: string,
    args: readonly string[],
  ): { status: number | null; out: string; err: string } {
    const ran = spawnSync(process.execPath, [path.join(preset, script), ...args], {
      cwd: app,
      encoding: "utf8",
    });
    return { err: ran.stderr, out: ran.stdout, status: ran.status };
  }

  test.each([
    ["tasks.ts", ["verify"], "Run vp run verify, with --stage NAME"],
    ["tasks.ts", ["fixtures", "new"], "Run vp run fixtures check, vp run fixtures new OPERATION"],
    ["tasks.ts", ["fixtures", "show"], "Run vp run fixtures show NAME, a fixture's file"],
    ["client.ts", ["pull"], "Run vp run client-pull PATH TAG"],
    ["shot.ts", [], "Run vp run shot ROUTE"],
  ])("%s %j --help prints how to run it and passes", (script, args, start) => {
    const ran = run(script, [...args, "--help"]);
    expect(ran.out.startsWith(start), ran.out).toBe(true);
    expect([ran.status, ran.err]).toStrictEqual([0, ""]);
  });

  test.each([
    ["tasks.ts", ["docs"], "ERROR vp run docs takes no --full: "],
    ["client.ts", ["check"], "ERROR vp run client-check takes no --full: "],
    ["shot.ts", ["/"], "ERROR vp run shot takes no --full: "],
  ])("%s %j --full fails with one line that names its flags", (script, args, start) => {
    const ran = run(script, [...args, "--full"]);
    expect(ran.err.startsWith(start), ran.err).toBe(true);
    expect(ran.err.trimEnd().split("\n")).toHaveLength(1);
    expect(ran.status).toBe(1);
  });
});
