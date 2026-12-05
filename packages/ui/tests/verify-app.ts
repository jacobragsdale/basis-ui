/* What the tests of `vp run verify` on a whole app share: a copy of packages/example as an app of its own, and the
 * framework tasks' script run in it as the preset runs it, Node on src/preset/tasks.ts in the app's root, outside CI
 * wherever the tests run. */

import { spawn } from "node:child_process";
import { once } from "node:events";
import { cpSync, mkdtempSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { text as textOf } from "node:stream/consumers";
import { fileURLToPath } from "node:url";

import { syncWrite } from "#preset/sync.ts";
import { verifyReportSchema } from "#preset/verify-report.ts";
import type { VerifyReport } from "#preset/verify-report.ts";

const packageRoot = fileURLToPath(new URL("..", import.meta.url));
const script = path.join(packageRoot, "src/preset/tasks.ts");
const example = path.join(packageRoot, "../example");

/** What the runs of the whole app take at most, one after another, on a machine running the other test files. */
const appTimeout = 240_000;

/** The environment without git's variables, which a commit hook sets, or Vitest's, which would reach the app's own;
 * and outside CI, which verify reads from `CI` and `TF_BUILD`, unless a test says otherwise. */
const environment = {
  ...Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => !name.startsWith("GIT_") && !name.startsWith("VITEST") && name !== "NODE_ENV",
    ),
  ),
  BASIS_TEST_DOM: "node",
  CI: "",
  TF_BUILD: "",
};

interface Run {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/** As `runIn`, with `env` over the test's environment. */
async function runWith(env: NodeJS.ProcessEnv, root: string, ...args: string[]): Promise<Run> {
  const child = spawn(process.execPath, [script, ...args], {
    cwd: root,
    env: { ...environment, ...env },
  });
  const [stdout, stderr, closed] = await Promise.all([
    textOf(child.stdout),
    textOf(child.stderr),
    once(child, "close"),
  ]);
  const status: unknown = closed[0];
  return { status: typeof status === "number" ? status : null, stderr, stdout };
}

/** The framework tasks' script on `args` in `root`, without blocking the other runs. */
async function runIn(root: string, ...args: string[]): Promise<Run> {
  return runWith({}, root, ...args);
}

/** What is not the app's source: what installing, building, testing and running it leave behind. */
const leftBehind = new Set(["node_modules", "dist", ".fixtures", ".shots", "test-results"]);

/** A copy of packages/example as an app of its own, outside any workspace, with the framework's files it then needs. */
async function exampleApp(): Promise<string> {
  const root = mkdtempSync(path.join(tmpdir(), "basis-ui-verify-app-"));
  cpSync(example, root, {
    filter: (source) => !leftBehind.has(path.relative(example, source).split(path.sep)[0] ?? ""),
    recursive: true,
  });
  symlinkSync(path.join(example, "node_modules"), path.join(root, "node_modules"), "junction");
  await syncWrite(root);
  return root;
}

/** The report a `--json` run printed. */
function reportOf(run: Run): VerifyReport {
  const parsed: unknown = JSON.parse(run.stdout);
  return verifyReportSchema.parse(parsed);
}

export { appTimeout, exampleApp, packageRoot, reportOf, runIn, runWith };
export type { Run };
