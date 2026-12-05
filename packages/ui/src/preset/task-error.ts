/* How every task fails and ends: a failure is one line, or one a problem, that starts with ERROR and ends with the
 * fix; `--help` prints how to run the task; and `runTask` is the one place that prints either and sets the exit code,
 * for the tasks the preset gives an app (tasks.ts, client.ts, shot.ts) and the library's own scripts. */

/** What a task throws to end before its result: a failure, whose message is the line, or lines, the task prints; or,
 * with `help`, `--help`'s text, which the task prints and passes with, wherever its arguments are read. */
class TaskError extends Error {
  public readonly help: boolean;

  public constructor(message: string, { help = false }: { readonly help?: boolean } = {}) {
    super(message);
    this.name = "TaskError";
    this.help = help;
  }
}

/** What a task prints, and whether it failed, for a task such as verify that prints its report either way. */
interface Verdict {
  readonly text: string;
  readonly failed: boolean;
}

/** The line for a failure no task expected, a defect rather than a problem the app can fix. */
function unexpectedLine(task: string, error: unknown): string {
  return `ERROR ${task} failed: ${String(error)}; run it again, and report the message if it repeats.`;
}

/** What runTask prints, where, and whether the task failed. */
interface Ending extends Verdict {
  /** On stdout, rather than stderr. */
  readonly out: boolean;
}

/** The ending of a task that returned `done`. */
function returned(done: Verdict | string): Ending {
  return typeof done === "string"
    ? { failed: false, out: true, text: done }
    : { ...done, out: true };
}

/** The ending of a task that threw `error`: `--help`'s text, a failure's lines, or the line of one not expected. */
function thrown(task: string, error: unknown): Ending {
  if (error instanceof TaskError) {
    return { failed: !error.help, out: error.help, text: error.message };
  }
  return { failed: true, out: false, text: unexpectedLine(task, error) };
}

/** Runs `work`, the task `task` names as its user runs it, such as `vp run verify`: what it returns goes to stdout,
 * failing the process when it is a failed verdict; `--help`'s text goes to stdout; a TaskError's lines go to stderr and
 * fail the process, as does any other failure, as one line that says to run it again. */
async function runTask(
  task: string,
  work: () => Promise<Verdict | string> | Verdict | string,
): Promise<void> {
  const { failed, out, text } = await Promise.resolve()
    .then(work)
    .then(returned, (error: unknown) => thrown(task, error));
  (out ? process.stdout : process.stderr).write(text === "" ? "" : `${text}\n`);
  if (failed) {
    process.exitCode = 1;
  }
}

export { runTask, TaskError, unexpectedLine };
export type { Verdict };
