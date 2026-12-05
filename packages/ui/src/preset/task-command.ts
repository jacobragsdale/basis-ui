/* How a task of the preset names the script it runs. Vite+ echoes every task's command before its output, and an agent
 * reads that line on each call, so the script is named by its short path through the app's own
 * `node_modules/@basis/ui`, as `node_modules/@basis/ui/dist/preset/tasks.mjs`, rather than by the absolute path of
 * pnpm's store, over 200 characters. */

import { existsSync, lstatSync, realpathSync } from "node:fs";
import path from "node:path";

/** `file`'s real path, or `undefined` when there is nothing there. */
function realOf(file: string): string | undefined {
  try {
    return realpathSync(file);
  } catch {
    return undefined;
  }
}

/** Whether `file` is a link, as pnpm installs a package: from a registry or a tarball into its store, or from a
 * workspace, each linked into the app's `node_modules`. A package copied there whole, as a hoisting installer may, could
 * be the one a workspace's root holds for its packages, which run their tasks elsewhere. */
function isLink(file: string): boolean {
  try {
    return lstatSync(file).isSymbolicLink();
  } catch {
    return false;
  }
}

/** The package `cwd` is in: the nearest folder up from it with a package.json, where Vite+ runs the package's tasks,
 * though it loads the configuration in the folder `vp run` was called from. */
function packageFolder(cwd: string): string {
  let folder = cwd;
  while (!existsSync(path.join(folder, "package.json")) && path.dirname(folder) !== folder) {
    folder = path.dirname(folder);
  }
  return folder;
}

/** The script `script`, beside the preset, as a task's command names it: relative to the package `cwd` is in, when
 * that package links `@basis/ui` in its `node_modules` and the script is inside it, in forward slashes, which Node reads
 * on Windows too; otherwise its absolute path, quoted. */
function scriptArgument(script: string, cwd = process.cwd()): string {
  const linked = path.join(packageFolder(cwd), "node_modules", "@basis", "ui");
  const [installed, real] = [realOf(linked), realOf(script)];
  if (!isLink(linked) || installed === undefined || real === undefined) {
    return `"${script}"`;
  }
  const inside = path.relative(installed, real);
  return inside.startsWith("..") || path.isAbsolute(inside)
    ? `"${script}"`
    : ["node_modules", "@basis", "ui", ...inside.split(path.sep)].join("/");
}

export { scriptArgument };
