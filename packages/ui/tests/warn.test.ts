/* A WARNING line from @basis/ui/testing goes to the writer basisTest()'s setup file leaves, the terminal's stderr, so
 * a reporter that hides a passing test's console, as Vitest's `minimal` does for an agent, still shows it; with no
 * writer, to the console. */

import { existsSync } from "node:fs";

import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import { fixturesSetup, warningSetup } from "#preset/test-setup.ts";
import { warn, warningKey } from "#testing/warn.ts";

afterEach(() => {
  Reflect.deleteProperty(globalThis, warningKey);
  vi.restoreAllMocks();
});

describe(warn, () => {
  test("gives the lines, one text, to the writer the setup file left, and nothing to the console", async () => {
    const written: string[] = [];
    Reflect.set(globalThis, warningKey, async (text: string): Promise<void> => {
      written.push(text);
      await Promise.resolve();
    });
    const logged = vi.spyOn(console, "warn").mockReturnValue();
    await warn(["WARNING one: fix it.", "WARNING two: fix it."]);
    expect(written).toStrictEqual(["WARNING one: fix it.\nWARNING two: fix it."]);
    expect(logged).not.toHaveBeenCalled();
  });

  test("writes to the console in a run without basisTest()'s setup", async () => {
    const logged = vi.spyOn(console, "warn").mockReturnValue();
    await warn(["WARNING one: fix it."]);
    expect(logged.mock.calls).toStrictEqual([["WARNING one: fix it."]]);
  });

  test("writes nothing for no lines", async () => {
    const writer = vi.fn<(text: string) => void>();
    Reflect.set(globalThis, warningKey, writer);
    await warn([]);
    expect(writer).not.toHaveBeenCalled();
  });
});

test("basisTest()'s setup files are where it names them, in Chromium and without a browser", () => {
  const files = [fixturesSetup, warningSetup(true), warningSetup(false)];
  expect(files.filter((file) => !existsSync(file))).toStrictEqual([]);
});
