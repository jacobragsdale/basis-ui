/* Reading the app's files where one may be missing, for every task: a file's text or nothing, and the files under a
 * folder. */

import { existsSync, readdirSync } from "node:fs";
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

/** The JSON in `file`, or `undefined` when it cannot be read or is not JSON. */
async function readJson(file: string): Promise<unknown> {
  return jsonOf(await readOptional(file));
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
