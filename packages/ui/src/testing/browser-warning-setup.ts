/* The setup file `basisTest()` adds in Chromium: a warning (warn.ts) goes, by the browser command `basisTest()`
 * registers, to the stderr of Vitest's own process, which the browser has no other way to reach. */

import { commands } from "vite-plus/test/browser";

import { warningCommand, warningKey } from "./warn.ts";

Reflect.set(globalThis, warningKey, async (text: string): Promise<void> => {
  const command: unknown = Reflect.get(commands, warningCommand);
  if (typeof command === "function") {
    const written: unknown = Reflect.apply(command, undefined, [text]);
    await written;
  }
});
