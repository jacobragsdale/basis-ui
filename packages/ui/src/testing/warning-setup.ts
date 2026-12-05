/* The setup file `basisTest()` adds without a browser: a warning (warn.ts) goes to the test worker's stderr, which
 * Vitest passes to the terminal whatever its reporter shows of a passing test. It runs in Node, as such a test does. */

import { warningKey } from "./warn.ts";

Reflect.set(globalThis, warningKey, (text: string): void => {
  process.stderr.write(`${text}\n`);
});
