/* What a `--step` of `vp run shot` is, read from the text it is given before any page opens, and the check that an
 * upload's file is one the app holds; shot-steps.ts takes the steps. The grammar is in shot-steps.ts's header. Every
 * failure is one line that starts with ERROR and ends with the fix. */

import { statSync } from "node:fs";
import path from "node:path";

import { TaskError } from "./task-error.ts";

/** Where a step acts: an element a CSS selector picks, or the one a name picks. */
type Target = { readonly css: string } | { readonly name: string };

/** A point in an element, in CSS pixels from its top left corner. */
interface Point {
  readonly x: number;
  readonly y: number;
}

/** A step, and the text it was given as, which its failures quote. */
type Step = { readonly source: string } & (
  | {
      readonly action: "click" | "dblclick" | "hover";
      readonly target: Target;
      readonly at?: Point;
    }
  | { readonly action: "type"; readonly target: Target; readonly text: string }
  | { readonly action: "upload"; readonly target?: Target; readonly file: string }
  | { readonly action: "press"; readonly key: string }
  | { readonly action: "wait"; readonly ms: number }
  | { readonly action: "wait"; readonly target: Target }
);

const grammar =
  "a step is click:TARGET, dblclick:TARGET, hover:TARGET, type:TARGET=TEXT, upload:FILE, upload:TARGET=FILE, press:KEY, wait:MS or wait:TARGET, such as --step 'click:Save'";

/** The target `text` names. */
function targetOf(text: string): Target {
  if (text.startsWith("css=")) {
    return { css: text.slice("css=".length) };
  }
  return /^[#.[]/u.test(text) ? { css: text } : { name: text };
}

/** How each bracket changes the depth of brackets, inside which an `=` is a selector's. */
const bracketDepth: Readonly<Record<string, number>> = { "(": 1, ")": -1, "[": 1, "]": -1 };
const quotes = new Set(['"', "'"]);

/** Where the TARGET of `type:TARGET=TEXT` or `upload:TARGET=FILE` ends: at the first `=` outside brackets and quotes,
 * after a leading `css=`, or -1. */
function targetEnd(argument: string): number {
  let depth = 0;
  let quote: string | undefined = undefined;
  for (
    let index = argument.startsWith("css=") ? "css=".length : 0;
    index < argument.length;
    index += 1
  ) {
    const character = argument.charAt(index);
    if (quote !== undefined) {
      quote = character === quote ? undefined : quote;
    } else if (character === "=" && depth === 0) {
      return index;
    } else if (quotes.has(character)) {
      quote = character;
    } else {
      // A bracket that closes none, as the `)` of a name such as `Smile :)`, opens none either.
      depth = Math.max(0, depth + (bracketDepth[character] ?? 0));
    }
  }
  return -1;
}

/** What each action fails with when it is given nothing to act on. */
const nothingTo: Readonly<Record<string, string>> = {
  click:
    "names nothing to click: give a control's name or a CSS selector, such as click:Save or click:#save.",
  dblclick:
    "names nothing to double-click: give a control's name or a CSS selector, and a point in it for a canvas, such as dblclick:css=[role=grid]@180,52.",
  hover:
    "names nothing to hover over: give a control's name or a CSS selector, such as hover:Export or hover:#export.",
  press:
    "names no key: give a key or a chord, such as press:Enter, press:Escape or press:Control+k.",
  type: "names nothing to type into: write type:TARGET=TEXT, such as type:Amount=100 or type:#amount=100.",
  upload:
    "names no file to upload: give its path from the app's root, such as upload:tests/trades.csv, or the input first, as upload:CSV or Excel file=tests/trades.csv.",
  wait: "says nothing to wait for: give milliseconds or what to wait for, such as wait:500 or wait:Saved.",
};

/** The failure of the step `source`, for `reason`. */
function stepError(source: string, reason: string): TaskError {
  return new TaskError(`ERROR --step ${JSON.stringify(source)} ${reason}`);
}

/** The `type` step `source` is, from its `argument`, TARGET=TEXT. */
function typeStep(source: string, argument: string): Step {
  const end = targetEnd(argument);
  if (end === -1) {
    throw stepError(
      source,
      "gives no text to type: write type:TARGET=TEXT, such as type:#amount=100, with nothing after = to clear the field.",
    );
  }
  if (end === 0) {
    throw stepError(source, nothingTo["type"] ?? "");
  }
  const target = targetOf(argument.slice(0, end));
  return { action: "type", source, target, text: argument.slice(end + 1) };
}

/** The `upload` step `source` is, from its `argument`, FILE or TARGET=FILE. */
function uploadStep(source: string, argument: string): Step {
  const end = targetEnd(argument);
  if (end === -1) {
    return { action: "upload", file: argument, source };
  }
  const file = argument.slice(end + 1);
  if (end === 0 || file.trim() === "") {
    throw stepError(source, nothingTo["upload"] ?? "");
  }
  return { action: "upload", file, source, target: targetOf(argument.slice(0, end)) };
}

/** A click's, double click's or hover's target, and the point `@X,Y` at its end, if any. */
function pointedStep(
  action: "click" | "dblclick" | "hover",
  source: string,
  argument: string,
): Step {
  const point = /@(?<x>\d+),(?<y>\d+)$/u.exec(argument);
  const { x, y } = point?.groups ?? {};
  if (point === null || x === undefined || y === undefined) {
    return { action, source, target: targetOf(argument) };
  }
  const target = argument.slice(0, point.index);
  if (target === "" || target === "css=") {
    throw stepError(source, nothingTo[action] ?? "");
  }
  return { action, at: { x: Number(x), y: Number(y) }, source, target: targetOf(target) };
}

/** The step of `action` that `source` is, from its `argument`, which is not empty. */
function stepFor(action: string, source: string, argument: string): Step {
  switch (action) {
    case "type": {
      return typeStep(source, argument);
    }
    case "upload": {
      return uploadStep(source, argument);
    }
    case "dblclick":
    case "hover": {
      return pointedStep(action, source, argument);
    }
    case "press": {
      return { action, key: argument, source };
    }
    case "wait": {
      return /^\d+$/u.test(argument)
        ? { action, ms: Number(argument), source }
        : { action, source, target: targetOf(argument) };
    }
    default: {
      return pointedStep("click", source, argument);
    }
  }
}

/** The step `source` is, as `--step` gives it, or the failure that says how to write it. */
function stepOf(source: string): Step {
  const colon = source.indexOf(":");
  const action = colon === -1 ? "" : source.slice(0, colon);
  const argument = source.slice(colon + 1);
  if (!Object.hasOwn(nothingTo, action)) {
    throw stepError(source, `names no action: ${grammar}.`);
  }
  if (argument.trim() === "" || argument === "css=") {
    throw stepError(source, nothingTo[action] ?? "");
  }
  return stepFor(action, source, argument);
}

/** Fails with the first upload whose file is not a file in the app at `root`, before any page opens. */
function checkStepFiles(root: string, steps: readonly Step[]): void {
  for (const step of steps) {
    if (step.action === "upload") {
      const resolved = path.resolve(root, step.file);
      const inside = path.relative(root, resolved);
      // `..trades.csv` is a file in the app; `..` and `../trades.csv` are outside it.
      if (path.isAbsolute(step.file) || inside === ".." || inside.startsWith(`..${path.sep}`)) {
        throw stepError(
          step.source,
          `names ${step.file}, which is outside the app: copy the file into the app, such as under tests/ or fixtures/, and give its path from the app's root, as upload:tests/trades.csv.`,
        );
      }
      if (!(statSync(resolved, { throwIfNoEntry: false })?.isFile() ?? false)) {
        throw stepError(
          step.source,
          `names ${step.file}, which is not a file in the app: write the file first, or give the path of one from the app's root, such as upload:tests/trades.csv or upload:fixtures/trades.csv.`,
        );
      }
    }
  }
}

export { checkStepFiles, stepOf, targetOf };
export type { Step, Target };
