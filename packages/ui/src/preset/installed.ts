/* What the app at a root has installed, and what its package.json names, for the tasks that compare the two: the one
 * place a task reads a package.json. */

import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import { z } from "zod";

import { jsonOf, readJson } from "./files.ts";

const versionSchema = z.object({ version: z.string() });
const versionsSchema = z.record(z.string(), z.string());
/** What a package.json says of its dependencies. */
const manifestSchema = z.object({
  dependencies: versionsSchema.optional(),
  devDependencies: versionsSchema.optional(),
  optionalDependencies: versionsSchema.optional(),
});

/** What a promise's failure is turned into where only success matters: nothing. */
function ignored(): null {
  return null;
}

/** A version written exactly, as basis-ui's packages are pinned, such as `0.4.0` or `0.5.0-rc.1`. */
const exactVersion = /^\d+\.\d+\.\d+(?:-[\w.]+)?$/u;

/** How two prerelease identifiers compare, as semver orders them: numbers by value, before any word. */
function compareIdentifiers(left: string, right: string): number {
  const numeric = /^\d+$/u;
  if (numeric.test(left) && numeric.test(right)) {
    return Math.sign(Number(left) - Number(right));
  }
  if (numeric.test(left) !== numeric.test(right)) {
    return numeric.test(left) ? -1 : 1;
  }
  return left.localeCompare(right, "en");
}

/** How two lists compare, item by item with `compare`, then a shorter list before a longer one it begins. */
function compareLists(
  left: readonly string[],
  right: readonly string[],
  compare: (one: string, other: string) => number,
): number {
  const index = left.findIndex(
    (item, at) => at >= right.length || compare(item, right[at] ?? "") !== 0,
  );
  if (index === -1) {
    return Math.sign(left.length - right.length);
  }
  const other = right[index];
  return other === undefined ? 1 : compare(left[index] ?? "", other);
}

/** How two numbers of a version compare. */
function compareNumbers(left: string, right: string): number {
  return Math.sign(Number(left) - Number(right));
}

/** How two exact versions compare, as semver orders them: below zero when `left` is older, zero when they are one. A
 * prerelease, such as `0.5.0-rc.1`, comes before its release. */
function compareVersions(left: string, right: string): number {
  const [leftCore = "", ...leftPre] = left.split("-");
  const [rightCore = "", ...rightPre] = right.split("-");
  const cores = compareLists(leftCore.split("."), rightCore.split("."), compareNumbers);
  if (cores !== 0 || (leftPre.length === 0 && rightPre.length === 0)) {
    return cores;
  }
  if (leftPre.length === 0 || rightPre.length === 0) {
    return leftPre.length === 0 ? 1 : -1;
  }
  return compareLists(
    leftPre.join("-").split("."),
    rightPre.join("-").split("."),
    compareIdentifiers,
  );
}

/** The package.json of `name` installed for the app at `root`, or `undefined` when it is not installed. It looks in the
 * app's node_modules first, as installed now, since Node caches what it resolved once, which `vp run upgrade` changes
 * mid-run, then where Node resolves it from the app. */
function installedManifest(root: string, name: string): string | undefined {
  const direct = path.join(root, "node_modules", name, "package.json");
  if (existsSync(direct)) {
    return direct;
  }
  try {
    return createRequire(path.join(root, "package.json")).resolve(`${name}/package.json`);
  } catch {
    return undefined;
  }
}

/** The version the package.json at `file` gives, or `undefined` when it cannot be read or gives none. */
async function versionAt(file: string): Promise<string | undefined> {
  const parsed = versionSchema.safeParse(await readJson(file));
  return parsed.success ? parsed.data.version : undefined;
}

/** The version of `name` installed for the app at `root`, or `undefined` when it is not installed. */
async function installedVersion(root: string, name: string): Promise<string | undefined> {
  const manifest = installedManifest(root, name);
  return manifest === undefined ? undefined : versionAt(manifest);
}

/** Every dependency the package.json `text` names, development and optional ones included, with its version spec. */
function dependenciesIn(text: string | undefined): ReadonlyMap<string, string> {
  const manifest = manifestSchema.safeParse(jsonOf(text));
  const {
    dependencies = {},
    devDependencies = {},
    optionalDependencies = {},
  } = manifest.success ? manifest.data : {};
  return new Map(Object.entries({ ...optionalDependencies, ...devDependencies, ...dependencies }));
}

/** Every dependency the app's package.json names, development and optional ones included, with its version spec. */
function appDependencies(root: string): ReadonlyMap<string, string> {
  const file = path.join(root, "package.json");
  return dependenciesIn(existsSync(file) ? readFileSync(file, "utf8") : undefined);
}

/** The command that installs the Chromium Playwright `version` pins. It runs that Playwright from the feed, since it is
 * `@basis/ui`'s dependency rather than the app's, so `vp exec playwright` finds no command in an app. */
function chromiumInstall(version: string): string {
  return `vp dlx playwright@${version} install chromium`;
}

/** The libraries a Chromium that failed to start names as missing, from Playwright's error or the browser's own. */
function missingLibraries(said: string): readonly string[] | undefined {
  if (!/missing dependencies|missing libraries|error while loading shared libraries/iu.test(said)) {
    return undefined;
  }
  const named = said.match(/\blib[\w+.-]*?\.so(?:\.\d+)*/gu);
  return named === null ? [] : [...new Set(named)];
}

/** The ERROR line for a Chromium that `launch` could not start, from what it said: not installed, installed but
 * missing system libraries, which `install-deps` installs, or another failure; each ends by running `task` again. */
function chromiumFailure(said: string, version: string, task: string): string {
  if (said.includes("Executable doesn't exist")) {
    return `ERROR Playwright ${version}'s Chromium is not installed: run ${chromiumInstall(version)}, with PLAYWRIGHT_DOWNLOAD_HOST set to a mirror of Playwright's downloads where its own site cannot be reached, then vp run ${task} again.`;
  }
  const libraries = missingLibraries(said);
  if (libraries !== undefined) {
    const named = libraries.length === 0 ? "" : ` (${libraries.join(", ")})`;
    return `ERROR Playwright ${version}'s Chromium is installed, but cannot start, since the system lacks libraries it needs${named}: run sudo vp dlx playwright@${version} install-deps chromium, then vp run ${task} again.`;
  }
  const [first = ""] = said.split("\n");
  return `ERROR Chromium did not start (${first}): run ${chromiumInstall(version)}, then vp run ${task} again, and report the message if it repeats.`;
}

export {
  appDependencies,
  chromiumFailure,
  chromiumInstall,
  compareVersions,
  dependenciesIn,
  exactVersion,
  ignored,
  installedManifest,
  installedVersion,
  versionAt,
  versionSchema,
};
