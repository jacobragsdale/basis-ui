/* The desktop's setup, checked, with the fix for each problem:
 *
 *   vp run doctor   prints one line for each check that passes, then one ERROR line for each that fails, ending with
 *                   its fix
 *
 * It checks the Node that runs the tasks, the certificate file NODE_EXTRA_CA_CERTS names and one HTTPS request to the
 * registry (doctor-environment.ts), git and the clone, that git runs Vite+'s hooks, that the installed packages are
 * the ones package.json pins, that Playwright's Chromium starts, for `vp test`, `vp run shot` and the budget, and
 * `BASIS_API_URL` when it is set. */

import { existsSync } from "node:fs";
import path from "node:path";

import { chromium } from "playwright";

import { environmentFindings, failed, passed } from "./doctor-environment.ts";
import type { Finding } from "./doctor-environment.ts";
import { git, refusedClone } from "./git.ts";
import { appDependencies, chromiumFailure, exactVersion, installedVersion } from "./installed.ts";
import { playwrightVersion } from "./shot-page.ts";
import { readArgs } from "./task-args.ts";
import { TaskError } from "./task-error.ts";

/** The folder Vite+'s hook dispatcher lives in, which `vp config` installs and git's `core.hooksPath` names. */
const hooksPath = ".vite-hooks/_";
/** The packages whose installed version must be the one package.json pins. */
const pinned = new Set(["@basis/ui", "@basis/parallax", "vite-plus", "typescript", "react"]);

/** git, and whether the app's folder is a clone. */
function gitFindings(root: string): readonly Finding[] {
  const version = git(root, ["--version"]);
  if (version === undefined) {
    return [
      failed(
        "git is not on the PATH: install Git, Git for Windows on a Windows desktop, then run vp run doctor again.",
      ),
    ];
  }
  const top = git(root, ["rev-parse", "--show-toplevel"]);
  if (top !== undefined) {
    return [passed(version), passed(`a git clone at ${top}`)];
  }
  const refused = refusedClone(root, "vp run doctor again");
  return [
    passed(version),
    refused === undefined
      ? failed(
          "this folder is not a git clone, so no hook runs: clone the app's repo, or run git init, then vp config.",
        )
      : { line: refused, ok: false },
  ];
}

/** Whether git runs the hooks in `.vite-hooks/`: set to Vite+'s folder, which git reads from the clone's top, and
 * that folder holding Vite+'s dispatcher, which `vp config` writes and git does not keep, so a fresh clone or worktree
 * lacks it until `vp install` runs. */
function hooksFinding(root: string): Finding {
  const top = git(root, ["rev-parse", "--show-toplevel"]);
  const configured = git(root, ["config", "core.hooksPath"]);
  if (top !== undefined && path.resolve(top) !== path.resolve(root) && configured !== hooksPath) {
    return passed(
      `nested app under ${top}: git hooks are owned by the parent repo (${configured ?? "default"})`,
    );
  }
  if (configured !== hooksPath) {
    return failed(
      `git runs its hooks from ${configured ?? "its own folder"}, not Vite+'s ${hooksPath}, so the commit and push hooks never run: run vp config.`,
    );
  }
  const folder = path.join(top ?? root, hooksPath);
  if (!existsSync(path.join(folder, "h"))) {
    return failed(
      `git runs its hooks from ${hooksPath}, but ${folder} holds no Vite+ hooks, as in a clone or worktree vp install has not run in: run vp install, which runs vp config.`,
    );
  }
  return passed(`git runs the hooks in .vite-hooks/`);
}

/** Each pinned package package.json names, installed at the version it pins. */
function dependencyFindings(root: string): readonly Finding[] {
  const wanted = [...appDependencies(root)].filter(([name]) => pinned.has(name));
  const installed = wanted.map(([name]) => installedVersion(root, name));
  return wanted.map(([name, spec], index) => {
    const version = installed[index];
    if (version === undefined) {
      return failed(`${name} is not installed: run vp install.`);
    }
    return exactVersion.test(spec) && spec !== version
      ? failed(
          `node_modules holds ${name} ${version}, but package.json pins ${spec}: run vp install.`,
        )
      : passed(`${name} ${version}`);
  });
}

/** How long Chromium may take to start. */
const launchMs = 30_000;

/** Whether the Chromium that `@basis/ui`'s Playwright pins starts, as `vp test`, `vp run shot` and the budget start it:
 * one downloaded may still lack the system's libraries, as on a fresh Ubuntu in WSL. Playwright itself is there: the
 * tasks' script imports it, through the budget's and the shot's modules, before any task runs. */
async function chromiumFinding(): Promise<Finding> {
  const version = playwrightVersion();
  try {
    const browser = await chromium.launch({ headless: true, timeout: launchMs });
    await browser.close();
    return passed(
      `Playwright ${version}'s Chromium starts, for vp test, vp run shot and the budget`,
    );
  } catch (error) {
    return { line: chromiumFailure(String(error), version, "doctor"), ok: false };
  }
}

/** Where `vp dev` sends `/api`: fixture mode, or a live API at an http or https address. */
function apiFinding(): Finding {
  const target = process.env["BASIS_API_URL"];
  if (target === undefined || target === "") {
    return passed("vp dev runs in fixture mode, since BASIS_API_URL is not set");
  }
  return URL.canParse(target) && /^https?:$/u.test(new URL(target).protocol)
    ? passed(`vp dev calls the API at ${target}, from BASIS_API_URL`)
    : failed(
        `BASIS_API_URL is ${target}, not an http or https address: set it to the API's, such as http://127.0.0.1:8000, or unset it for fixture mode.`,
      );
}

/** `vp run doctor`. */
async function doctor(root: string, args: readonly string[]): Promise<string> {
  const usage = "run vp run doctor alone";
  if (readArgs(args, { flags: {}, task: "vp run doctor", usage }).positionals.length > 0) {
    throw new TaskError(`ERROR vp run doctor takes no arguments: ${usage}.`);
  }
  const findings = [
    ...(await environmentFindings(root)),
    ...gitFindings(root),
    hooksFinding(root),
    ...dependencyFindings(root),
    await chromiumFinding(),
    apiFinding(),
  ];
  const errors = findings.filter((finding) => !finding.ok).map((finding) => finding.line);
  const passes = findings.filter((finding) => finding.ok).map((finding) => `ok ${finding.line}`);
  if (errors.length > 0) {
    process.stdout.write(`${passes.join("\n")}\n`);
    throw new TaskError(errors.join("\n"));
  }
  return passes.join("\n");
}

export { doctor };
