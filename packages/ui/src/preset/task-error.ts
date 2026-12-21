/* How a task fails and ends: a failure is one line, or one a problem, that starts with ERROR and ends with the fix;
 * `--help` prints how to run the task; and `runTask` is the one place that prints either and sets the exit code. */

/** What a task throws to end before its result: a failure, whose message is the line, or lines, the task prints; or,
 * with `help`, `--help`'s text, which the task prints and passes with. */
class TaskError extends Error {
  public readonly help: boolean;

  public constructor(message: string, { help = false }: { readonly help?: boolean } = {}) {
    super(message);
    this.name = "TaskError";
    this.help = help;
  }
}

/** Runs `work`, the task `task` names as its user runs it, such as `vp run client-check`: what it returns goes to
 * stdout, as does `--help`'s text; a TaskError's lines go to stderr and fail the process, as does any other failure, a
 * defect rather than a problem the app can fix, as one line that says to run it again. */
async function runTask(task: string, work: () => Promise<string> | string): Promise<void> {
  try {
    process.stdout.write(`${await work()}\n`);
  } catch (error) {
    if (error instanceof TaskError && error.help) {
      process.stdout.write(`${error.message}\n`);
      return;
    }
    const line =
      error instanceof TaskError
        ? error.message
        : `ERROR ${task} failed: ${String(error)}; run it again, and report the message if it repeats.`;
    process.stderr.write(`${line}\n`);
    process.exitCode = 1;
  }
}

export { runTask, TaskError };
