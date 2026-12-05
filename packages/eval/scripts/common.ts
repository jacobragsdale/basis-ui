/* What the harness's scripts share: where the evals live, the checkout's commit, the models, running a command, and
 * reading the command line. Every failure is one line that starts with ERROR and ends with the fix. */

import { spawnSync } from "node:child_process";
import type { SpawnSyncOptions } from "node:child_process";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { z } from "zod";

/** The checkout this package is in. */
const repo = fileURLToPath(new URL("../../..", import.meta.url));
/** This package, which holds the base app's files and the tasks. */
const evalPackage = fileURLToPath(new URL("..", import.meta.url));
const tasksFolder = path.join(evalPackage, "tasks");

/** Where tarballs, base apps and trials go: `BASIS_UI_EVALS`, or `~/.cache/basis-ui-evals`. */
function evalsRoot(): string {
  return process.env["BASIS_UI_EVALS"] ?? path.join(homedir(), ".cache", "basis-ui-evals");
}

/** The model each short name runs. */
const models: Readonly<Record<string, string>> = {
  haiku: "claude-haiku-5-5",
  opus: "claude-opus-5-5",
  sonnet: "claude-sonnet-5-5",
};

/** The base app's package name and its API repo's folder name, beside a trial's app. */
const appName = "desk-ui";
const apiRepoName = "desk-api";

/** What a step throws: its message is the ERROR line the script prints. */
class EvalError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "EvalError";
  }
}

interface RunOptions {
  readonly cwd: string;
  readonly env?: NodeJS.ProcessEnv;
  /** Print the command's output (the default), or keep it quiet and return it. */
  readonly quiet?: boolean;
}

/** What a command printed, and how it ended. */
interface Ran {
  readonly ok: boolean;
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/** The most output a command may print before it is cut, 256 MiB. */
const maxOutput = 268_435_456;

/** Runs a command to its end, and says how it ended rather than throwing. */
function attempt(command: readonly string[], options: RunOptions): Ran {
  const [program = "", ...args] = command;
  const spawnOptions: SpawnSyncOptions = {
    cwd: options.cwd,
    encoding: "utf8",
    env: options.env ?? process.env,
    maxBuffer: maxOutput,
    stdio: options.quiet === true ? ["ignore", "pipe", "pipe"] : "inherit",
  };
  const result = spawnSync(program, args, spawnOptions);
  return {
    ok: result.status === 0,
    status: result.status,
    stderr: typeof result.stderr === "string" ? result.stderr : "",
    stdout: typeof result.stdout === "string" ? result.stdout : "",
  };
}

/** Runs a command, and throws its ERROR line when it fails. */
function run(command: readonly string[], options: RunOptions): string {
  const ran = attempt(command, options);
  if (!ran.ok) {
    const said = ran.stderr.trim().split("\n").at(-1) ?? "";
    throw new EvalError(
      `ERROR ${command.join(" ")} exited with ${String(ran.status)} in ${options.cwd}${said === "" ? "" : `: ${said}`}`,
    );
  }
  return ran.stdout;
}

/** The checkout's short commit, which names its tarballs and base app. */
function shortCommit(): string {
  return run(["git", "rev-parse", "--short", "HEAD"], { cwd: repo, quiet: true }).trim();
}

/** Whether the checkout has changes git has not committed, which the commit does not name. */
function checkoutIsDirty(): boolean {
  const status = run(["git", "status", "--porcelain", "--untracked-files=no"], {
    cwd: repo,
    quiet: true,
  });
  return status.trim() !== "";
}

/** The machine's environment without what a commit hook, a workspace's package manager or a Claude session sets, so
 * that an app's commands find the app's own, plus the pnpmfile that installs the packed packages. */
function appEnvironment(pnpmfile: string): NodeJS.ProcessEnv {
  const dropped = ["GIT_", "npm_", "PNPM_", "CLAUDE", "VITE_PLUS_TASK", "REX_"];
  const kept = Object.entries(process.env).filter(
    ([name]) => !dropped.some((prefix) => name.startsWith(prefix)),
  );
  return { ...Object.fromEntries(kept), pnpm_config_pnpmfile: pnpmfile };
}

/** The command that grade's and prove's verify and checks run under, from `BASIS_EVAL_GATE`, such as a host's memory
 * gate: none when it is not set. */
function evalGate(): readonly string[] {
  return (process.env["BASIS_EVAL_GATE"] ?? "").split(" ").filter((part) => part !== "");
}

/** The value after `--name` in the arguments, or `undefined`. */
function option(args: readonly string[], name: string): string | undefined {
  const at = args.indexOf(`--${name}`);
  return at === -1 ? undefined : args[at + 1];
}

/** The arguments that are not options or their values. */
function positionals(args: readonly string[], withValues: readonly string[]): readonly string[] {
  return args.filter((arg, index) => {
    const previous = args[index - 1];
    const isValue = previous !== undefined && withValues.includes(previous.replace(/^--/u, ""));
    return !arg.startsWith("--") && !isValue;
  });
}

/** The ids of the tasks in `tasks/`, each a folder with a task.md. */
function taskIds(): readonly string[] {
  const ids = [
    "trades-table",
    "book-trade",
    "bond-page",
    "positions-grid",
    "change-page",
    "api-change",
    "cancel-trades",
    "amend-trade",
    "import-trades",
    "fix-blotter",
    "desk-risk",
    "api-v2",
  ];
  return ids.filter((id) => existsSync(path.join(tasksFolder, id, "task.md")));
}

/** Where the base app of `commit` is, and its manifest beside it. */
function baseOf(commit: string): { readonly app: string; readonly manifest: string } {
  const folder = path.join(evalsRoot(), "base");
  return { app: path.join(folder, commit), manifest: path.join(folder, `${commit}.json`) };
}

/** What `base` records beside a base app it made, once the app passed `vp run verify`. */
interface BaseManifest {
  readonly commit: string;
  readonly dirty: boolean;
  readonly made: string;
  readonly tarballs: string;
  readonly pnpmfile: string;
  readonly seconds: number;
}

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8"));
}

/** Writes `value` to `file` as indented JSON, through a file beside it renamed over it, so a reader sees the old
 * file or the new one whole, never one half written. */
function writeJson(file: string, value: unknown): void {
  const temporary = `${file}.${String(process.pid)}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(value, undefined, 2)}\n`);
  renameSync(temporary, file);
}

const manifestSchema = z.object({
  commit: z.string(),
  dirty: z.boolean(),
  made: z.string(),
  pnpmfile: z.string(),
  seconds: z.number(),
  tarballs: z.string(),
});

/** The manifest of `commit`'s base app, or the ERROR that says to make it. */
function readBase(commit: string): BaseManifest & { readonly app: string } {
  const { app, manifest } = baseOf(commit);
  if (!existsSync(manifest)) {
    throw new EvalError(
      `ERROR there is no base app for ${commit} at ${app}: run vp run @basis/eval#base in the checkout at that commit first.`,
    );
  }
  const read = manifestSchema.safeParse(readJson(manifest));
  if (!read.success) {
    throw new EvalError(
      `ERROR ${manifest} is not a base manifest: run vp run @basis/eval#base -- --force.`,
    );
  }
  return { ...read.data, app };
}

/** Prints a failure's ERROR line and makes the script exit 1. */
function fail(error: unknown): void {
  const message = error instanceof EvalError ? error.message : `ERROR ${String(error)}`;
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
}

/** Runs `main`, printing an EvalError's line, or any other failure's, and exiting 1. */
async function runMain(main: () => Promise<void> | void): Promise<void> {
  try {
    await main();
  } catch (error) {
    fail(error);
  }
}

export {
  EvalError,
  apiRepoName,
  appEnvironment,
  appName,
  attempt,
  baseOf,
  checkoutIsDirty,
  evalGate,
  evalPackage,
  evalsRoot,
  models,
  option,
  positionals,
  readBase,
  readJson,
  repo,
  run,
  runMain,
  shortCommit,
  taskIds,
  tasksFolder,
  writeJson,
};
export type { BaseManifest, Ran, RunOptions };
