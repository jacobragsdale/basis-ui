/* The one place `@basis/ui/testing` writes a warning: a line that fails nothing, such as `checkRoutes`' list of
 * fixtures no page asked for. It goes to the terminal's stderr, past the reporter, since a reporter may hide what a
 * passing test logs, as Vitest's `minimal` does, the one it picks when an agent runs it. `basisTest()`'s setup file
 * leaves the writer: the test worker's own stderr without a browser (warning-setup.ts), and Vitest's process's, by a
 * browser command, in Chromium (browser-warning-setup.ts). A run without `basisTest()` has none, and its warnings go to
 * the console, as the root lint allows here alone. */

/** Where the setup file leaves its writer: a key in the global registry, so the setup file and `@basis/ui/testing`
 * find the same one however each was loaded. */
const warningKey = Symbol.for("@basis/ui/testing:warning");

/** The browser command that writes a warning from Chromium to the stderr of Vitest's process. */
const warningCommand = "basisWarning";

/** Writes `lines`, each a `WARNING` line with its fix, to the test run's stderr, or nothing when there are none. */
async function warn(lines: readonly string[]): Promise<void> {
  if (lines.length === 0) {
    return;
  }
  const text = lines.join("\n");
  const writer: unknown = Reflect.get(globalThis, warningKey);
  if (typeof writer === "function") {
    const written: unknown = Reflect.apply(writer, undefined, [text]);
    await written;
    return;
  }
  console.warn(text);
}

export { warn, warningCommand, warningKey };
