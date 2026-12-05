/* The setup files `basisTest()` runs before each test file: the one that leaves `checkRoutes` a loader of the
 * fixture-mode plugin's test fixtures module (src/testing/fixtures-setup.ts), and the one that sends a warning to the
 * terminal (src/testing/warn.ts), in Chromium (src/testing/browser-warning-setup.ts) or without a browser
 * (src/testing/warning-setup.ts). Each is beside this module, as the client tasks'
 * script is: TypeScript in basis-ui's own workspace and JavaScript once built. And the browser command that writes a
 * warning from Chromium. */

import process from "node:process";
import { fileURLToPath } from "node:url";

import { warningCommand } from "#testing/warn.ts";

/** The setup file at `relative`, from this module's folder, as this module was loaded: TypeScript or built. */
function setupFile(relative: string): string {
  const extension = import.meta.url.endsWith(".ts") ? "ts" : "mjs";
  return fileURLToPath(new URL(`${relative}.${extension}`, import.meta.url));
}

const fixturesSetup = setupFile("../testing/fixtures-setup");

/** The setup file that sends a warning to the terminal, in Chromium or without a browser. */
function warningSetup(browser: boolean): string {
  return setupFile(browser ? "../testing/browser-warning-setup" : "../testing/warning-setup");
}

/** The browser command that writes a warning line from Chromium to this process's stderr, past the reporter. */
const warningCommands = {
  [warningCommand]: (_context: unknown, text: unknown): void => {
    if (typeof text === "string") {
      process.stderr.write(`${text}\n`);
    }
  },
};

export { fixturesSetup, warningCommands, warningSetup };
