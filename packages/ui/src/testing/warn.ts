/* The one place `@basis/ui/testing` writes to the console: a warning line that fails nothing, such as `checkRoutes`'
 * list of fixtures no page asked for. A test run's output is where it is read, and the root lint allows the console
 * here alone. */

/** Writes `lines`, each a `WARNING` line with its fix, to the test run's output, or nothing when there are none. */
function warn(lines: readonly string[]): void {
  if (lines.length > 0) {
    console.warn(lines.join("\n"));
  }
}

export { warn };
