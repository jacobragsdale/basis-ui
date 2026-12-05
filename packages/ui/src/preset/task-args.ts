/* Every task's arguments, read one way, with Node's `parseArgs`: a flag's value follows it, as `--stage lint`, or
 * follows `=` in the same word, as `--stage=lint`; a flag the task does not take, a switch given a value, or a flag
 * missing its value fails with one ERROR line that says how to run the task, which names its flags; and `--help`, or
 * `-h`, anywhere, prints that instead of running it. What the flags and the words left mean is each task's own. */

import { parseArgs } from "node:util";

import { TaskError } from "./task-error.ts";

/** A flag a task takes, by its name without the dashes. */
interface FlagSpec {
  /** Whether it takes a value, as `--stage NAME`, rather than standing alone, as `--json`. */
  readonly value?: true;
  /** The line a missing value fails with, rather than `ERROR TASK takes no --FLAG: USAGE.` */
  readonly missing?: string;
}

/** A task's arguments, as the user runs it. */
interface TaskSpec {
  /** The task as its user runs it, such as `vp run verify`. */
  readonly task: string;
  /** How to run it, a clause that names every flag, such as `run vp run verify, with --stage NAME ...`: it ends the
   * line of each failure, after a colon, and, capitalised, is what `--help` prints. */
  readonly usage: string;
  readonly flags: Readonly<Record<string, FlagSpec>>;
  /** The most words besides the flags it takes: a word past them fails as a flag it does not take does. Any number
   * unless set, for a task that says more of what it takes. */
  readonly most?: number;
}

/** One flag as given, with its value when it takes one. */
interface GivenFlag {
  readonly flag: string;
  readonly value?: string;
}

/** A task's arguments, read: the flags in the order given, and the words that are not flags. */
interface TaskArgs {
  readonly flags: readonly GivenFlag[];
  readonly positionals: readonly string[];
  /** Whether the flag `name` was given. */
  readonly has: (name: string) => boolean;
  /** Every value given to the flag `name`, in order. */
  readonly values: (name: string) => readonly string[];
}

/** The text `--help` prints for `spec`: how to run the task, as a sentence. */
function helpText({ usage }: TaskSpec): string {
  return `${usage.charAt(0).toUpperCase()}${usage.slice(1)}.`;
}

/** The line a flag `raw` fails with, as given, with its value when it should have none. */
function refused({ task, usage }: TaskSpec, raw: string, value?: string): TaskError {
  const given = value === undefined ? raw : `${raw} ${value}`;
  return new TaskError(`ERROR ${task} takes no ${given}: ${usage}.`);
}

/** A flag as `parseArgs` reads it: its name, as written, and its value, in the same word or the next. */
interface FlagToken {
  readonly name: string;
  readonly rawName: string;
  readonly value: string | undefined;
  readonly inlineValue: boolean | undefined;
}

/** The flag a token gives, or a failure that says why the task cannot take it. A value is missing when it is empty, or
 * is the next word and starts with `-`, as another flag does. */
function flagOf(spec: TaskSpec, token: FlagToken): GivenFlag {
  const { name, rawName, value, inlineValue } = token;
  const known = Object.hasOwn(spec.flags, name) ? spec.flags[name] : undefined;
  // A flag the task does not take is refused with its own word; a switch given a value, with the value.
  if (known === undefined || (known.value !== true && inlineValue === true)) {
    throw refused(spec, rawName, known === undefined ? undefined : value);
  }
  if (known.value !== true) {
    return { flag: name };
  }
  if (value === undefined || value === "" || (inlineValue !== true && value.startsWith("-"))) {
    throw known.missing === undefined ? refused(spec, rawName) : new TaskError(known.missing);
  }
  return { flag: name, value };
}

/** `args` read as `spec` says, or the failure of the first flag the task does not take, or `--help`'s text. */
function readArgs(args: readonly string[], spec: TaskSpec): TaskArgs {
  const options = Object.fromEntries(
    Object.entries(spec.flags).map(([name, flag]) => [
      name,
      { type: flag.value === true ? ("string" as const) : ("boolean" as const) },
    ]),
  );
  const { tokens } = parseArgs({
    allowPositionals: true,
    args: [...args],
    options,
    strict: false,
    tokens: true,
  });
  if (tokens.some((token) => token.kind === "option" && ["help", "h"].includes(token.name))) {
    throw new TaskError(helpText(spec), { help: true });
  }
  const flags = tokens.flatMap((token) => (token.kind === "option" ? [flagOf(spec, token)] : []));
  const positionals = tokens.flatMap((token) => (token.kind === "positional" ? [token.value] : []));
  const extra = positionals[spec.most ?? positionals.length];
  if (extra !== undefined) {
    throw refused(spec, extra);
  }
  return {
    flags,
    has: (name) => flags.some(({ flag }) => flag === name),
    positionals,
    values: (name) =>
      flags.flatMap(({ flag, value }) => (flag === name && value !== undefined ? [value] : [])),
  };
}

export { helpText, readArgs };
export type { FlagSpec, GivenFlag, TaskArgs, TaskSpec };
