/* The lines an agent added to a trial's app, read from git's diff against the trial's first commit, and the app's own
 * files among them that idioms.ts reads. */

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/** Each file's added line numbers, 1-based, by its path from the app's folder in the new tree. */
type AddedLines = ReadonlyMap<string, ReadonlySet<number>>;

/** Where a hunk is: the new file's next line number, and the old and new lines still to come. */
interface Hunk {
  next: number;
  oldLeft: number;
  newLeft: number;
}

/** What a diff has been read to: the files so far, the current file's added lines, and its current hunk. */
interface DiffReading {
  readonly added: Map<string, Set<number>>;
  lines: Set<number> | undefined;
  readonly hunk: Hunk;
}

const hunkHeader = /^@@ -\d+(?:,(?<old>\d+))? \+(?<next>\d+)(?:,(?<new>\d+))? @@/u;
const newPath = "+++ b/";

/** The app's files that are its own TypeScript: under src/, but not the generated client in src/api/, a hidden check
 * in src/__eval__/, a declaration file or a generated `*.gen.ts`. */
function countedFile(file: string): boolean {
  return (
    /^src\/.+\.tsx?$/u.test(file) &&
    !/^src\/(?:api|__eval__)\//u.test(file) &&
    !/(?:\.d\.ts|\.gen\.tsx?)$/u.test(file)
  );
}

/** Steps a hunk past one of its lines, returning the new file's line number when the line is added. A line with no
 * mark, which some tools leave of a blank context line, is context. */
function hunkLine(hunk: Hunk, line: string): number | undefined {
  const [mark] = line;
  const isOld = mark !== "+" && mark !== "\\";
  const isNew = mark !== "-" && mark !== "\\";
  hunk.oldLeft -= isOld ? 1 : 0;
  hunk.newLeft -= isNew ? 1 : 0;
  hunk.next += isNew ? 1 : 0;
  return mark === "+" ? hunk.next - 1 : undefined;
}

function startHunk(hunk: Hunk, line: string): void {
  const counts = hunkHeader.exec(line)?.groups;
  if (counts !== undefined) {
    hunk.oldLeft = Number(counts["old"] ?? 1);
    hunk.next = Number(counts["next"]);
    hunk.newLeft = Number(counts["new"] ?? 1);
  }
}

function readLine(reading: DiffReading, line: string): void {
  const { hunk } = reading;
  if (hunk.oldLeft > 0 || hunk.newLeft > 0) {
    const number = hunkLine(hunk, line);
    if (number !== undefined) {
      reading.lines?.add(number);
    }
  } else if (line.startsWith("+++ ")) {
    // A deleted file's new side is /dev/null, and adds nothing.
    reading.lines = line.startsWith(newPath) ? new Set() : undefined;
    if (reading.lines !== undefined) {
      reading.added.set(line.slice(newPath.length), reading.lines);
    }
  } else {
    startHunk(hunk, line);
  }
}

/** The lines a unified diff adds. A hunk is read by its header's counts, so an added line that starts with `+++` is
 * not taken for a file's header. */
function addedLines(diff: string): AddedLines {
  const reading: DiffReading = {
    added: new Map(),
    hunk: { newLeft: 0, next: 0, oldLeft: 0 },
    lines: undefined,
  };
  for (const line of diff.split("\n")) {
    readLine(reading, line);
  }
  return reading.added;
}

/** Every line of a file the diff does not show, such as one git does not track, as added. */
function everyLine(source: string): ReadonlySet<number> {
  return new Set(source.split("\n").map((_line, index) => index + 1));
}

/** Reads a file of the app at `app`, by its path from the app's folder, or `undefined` when it is gone. */
function appReader(app: string): (file: string) => string | undefined {
  return (file) => {
    const full = path.join(app, file);
    return existsSync(full) ? readFileSync(full, "utf8") : undefined;
  };
}

export { addedLines, appReader, countedFile, everyLine };
export type { AddedLines };
