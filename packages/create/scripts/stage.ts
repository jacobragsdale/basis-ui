/* What every stage of the template's proof (prove.ts) is given and runs with: the app's folders and environment, a
 * command run in it, and the error a stage throws. */

import { spawnSync } from "node:child_process";

interface Work {
  readonly root: string;
  readonly app: string;
  readonly tarballs: string;
  /** The environment the app's commands run in: the machine's, without what a commit hook or a workspace sets. */
  readonly env: NodeJS.ProcessEnv;
}

interface Stage {
  readonly name: string;
  readonly run: (work: Work) => void;
}

/** What a stage throws: its message says what failed, in the line that names the stage. */
class StageError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "StageError";
  }
}

/** Runs a command with its output on this one's, and throws when it fails. */
function run(
  env: NodeJS.ProcessEnv,
  cwd: string,
  [command = "", ...args]: readonly string[],
): void {
  const result = spawnSync(command, args, { cwd, env, stdio: "inherit" });
  if (result.status !== 0) {
    const exit = result.error?.message ?? `exited with ${String(result.status ?? result.signal)}`;
    throw new StageError(`${[command, ...args].join(" ")} ${exit}`);
  }
}

/** Runs a command, printing its output once it ends, and returns that output; throws when it fails. */
function runCaptured(
  env: NodeJS.ProcessEnv,
  cwd: string,
  [command = "", ...args]: readonly string[],
): string {
  const result = spawnSync(command, args, { cwd, encoding: "utf8", env });
  const output = `${result.stdout}${result.stderr}`;
  process.stdout.write(output);
  if (result.status !== 0) {
    const exit = result.error?.message ?? `exited with ${String(result.status ?? result.signal)}`;
    throw new StageError(`${[command, ...args].join(" ")} ${exit}`);
  }
  return output;
}

/** A git command in the app, whose output it returns. */
function git(work: Work, ...args: readonly string[]): string {
  const identity = ["-c", "user.name=Template", "-c", "user.email=template@example.com"];
  const result = spawnSync("git", [...identity, ...args], {
    cwd: work.app,
    encoding: "utf8",
    env: work.env,
    stdio: ["ignore", "pipe", "inherit"],
  });
  if (result.status !== 0) {
    throw new StageError(`git ${args.join(" ")} exited with ${String(result.status)}`);
  }
  return result.stdout;
}

export { StageError, git, run, runCaptured };
export type { Stage, Work };
