/* Reading the app's files where one may be missing, for every task: a file's text or nothing, and the files under a
 * folder. */

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";

/** The text of `file`, or `undefined` when it cannot be read, as when it is missing. */
async function readOptional(file: string): Promise<string | undefined> {
  try {
    return await readFile(file, "utf8");
  } catch {
    return undefined;
  }
}

/** `text` as JSON, or `undefined` when it is missing or is not JSON. */
function jsonOf(text: string | undefined): unknown {
  try {
    return text === undefined ? undefined : JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** The JSON in `file`, or `undefined` when it cannot be read or is not JSON. Synchronous, as a package.json or the
 * app's openapi.json is read where its answer decides what to do next. */
function readJson(file: string): unknown {
  try {
    return jsonOf(readFileSync(file, "utf8"));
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

export { filesUnder, jsonOf, readJson, readOptional };
