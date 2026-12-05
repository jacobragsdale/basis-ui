/* A copy of the base app for one task, as a trial and the checks' proof make it: the base's files without its
 * node_modules, git history or build output, the task's setup/ laid over them, the task's API repo beside the app when
 * it has an api/ folder, then an offline install from pnpm's store and one commit. */

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { apiRepoName, attempt, run, tasksFolder } from "./common.ts";

/** What the copy leaves out: the install, which is made again, and what a run of the app writes. */
const notCopied = new Set([
  ".git",
  "node_modules",
  "dist",
  ".vitest",
  ".shots",
  ".playwright-cli",
  "__screenshots__",
]);

const identity = ["-c", "user.name=Eval", "-c", "user.email=eval@example.com"];

function git(cwd: string, env: NodeJS.ProcessEnv, ...args: readonly string[]): void {
  run(["git", ...identity, ...args], { cwd, env, quiet: true });
}

/** Commits everything in the API's repo, tagged `tag`. */
function commitTag(repoFolder: string, env: NodeJS.ProcessEnv, tag: string): void {
  git(repoFolder, env, "add", "--all");
  git(repoFolder, env, "commit", "--quiet", "--message", tag);
  git(repoFolder, env, "tag", tag);
}

/** The API's repo at the base's version, its document the app's, tagged v1.0.0. */
function startApiRepo(
  repoFolder: string,
  options: { readonly app: string; readonly env: NodeJS.ProcessEnv },
): void {
  mkdirSync(repoFolder, { recursive: true });
  run(["git", "init", "--quiet", "--initial-branch=main"], { cwd: repoFolder, quiet: true });
  cpSync(path.join(options.app, "openapi.json"), path.join(repoFolder, "openapi.json"));
  writeFileSync(path.join(repoFolder, "README.md"), "The desk API's document, openapi.json.\n");
  commitTag(repoFolder, options.env, "v1.0.0");
}

/** The API's repo, beside the app: the base's document as its first tag, then each folder of the task's api/ as a tag
 * of its own, in the order of their names, so `vp run client-pull ../desk-api TAG` reads it as from a clone. */
function makeApiRepo(options: {
  readonly task: string;
  readonly app: string;
  readonly env: NodeJS.ProcessEnv;
}): void {
  const versions = path.join(tasksFolder, options.task, "api");
  if (!existsSync(versions)) {
    return;
  }
  const repoFolder = path.join(path.dirname(options.app), apiRepoName);
  startApiRepo(repoFolder, options);
  for (const tag of readdirSync(versions).toSorted()) {
    cpSync(path.join(versions, tag), repoFolder, { recursive: true });
    commitTag(repoFolder, options.env, tag);
  }
}

/** Installs the app from pnpm's store, offline, falling back to a normal install when the store lacks a package. */
function install(app: string, env: NodeJS.ProcessEnv): void {
  const offline = attempt(["vp", "install", "--offline", "--no-frozen-lockfile"], {
    cwd: app,
    env,
    quiet: true,
  });
  if (!offline.ok) {
    run(["vp", "install", "--no-frozen-lockfile"], { cwd: app, env, quiet: true });
  }
}

/** The base app copied to `app` for `task`, installed and committed once. */
function copyApp(options: {
  readonly base: string;
  readonly app: string;
  readonly task: string;
  readonly env: NodeJS.ProcessEnv;
}): void {
  const { app, base, env, task } = options;
  cpSync(base, app, {
    filter: (source) => !notCopied.has(path.basename(source)),
    recursive: true,
    verbatimSymlinks: true,
  });
  const setup = path.join(tasksFolder, task, "setup");
  if (existsSync(setup)) {
    cpSync(setup, app, { recursive: true });
  }
  makeApiRepo({ app, env, task });
  // Before the install, so that `prepare` installs the app's hooks, as @basis/create's creator does.
  run(["git", "init", "--quiet", "--initial-branch=main"], { cwd: app, env, quiet: true });
  install(app, env);
  git(app, env, "add", "--all");
  git(app, env, "commit", "--quiet", "--no-verify", "--message", "The desk UI");
}

export { copyApp };
