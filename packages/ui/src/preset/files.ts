/* Reading the app's files where one may be missing: a file's JSON or nothing, and the files under a folder. */

import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

/** The JSON in `file`, or `undefined` when it cannot be read or is not JSON. Synchronous, as the app's
 * openapi.json is read where its answer decides what to do next. */
function readJson(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return undefined;
  }
}

/** Every file under `folder`, at any depth, by its path from `root` with `/` between its parts, in order; none when the
 * folder is missing. */
function filesUnder(root: string, folder: string): string[] {
  const directory = path.join(root, folder);
  if (!existsSync(directory)) {
    return [];
  }
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path.relative(root, path.join(entry.parentPath, entry.name)).replaceAll("\\", "/"),
    )
    .toSorted();
}

export { filesUnder, readJson };
