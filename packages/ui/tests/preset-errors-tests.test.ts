/* The preset's lint of an app's tests, as an agent first writes them (round 2's trials): a test that sets up, acts and
 * asserts more than ten things passes, since `eslint/max-statements` holds source only, and a browser test may be named
 * `*.browser.test.tsx` with no JSX in it, as the docs said, while any other `.tsx` file with none is still refused.
 * The probe runs `vp lint` in packages/consumer, the app configured exactly as the README says. */

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { afterAll, describe, expect, test, vi } from "vite-plus/test";

import { basisTest } from "#preset/index.ts";

import { consumer, lintDiagnostics } from "./lint-probe.ts";

// Each test here starts vp, which a busy CI runner can make take many seconds.
vi.setConfig({ testTimeout: 60_000 });

const folder = ".lint-probe-tests";
const probeFolder = new URL(`${folder}/`, consumer);

/** A test of twelve statements, with no JSX: a page opened, and what it shows and sends checked. */
const longTest = `import { expect, test } from "vite-plus/test";

test("adds each leg", () => {
  let total = 0;
  total += 1;
  total += 1;
  total += 1;
  total += 1;
  total += 1;
  total += 1;
  total += 1;
  total += 1;
  total += 1;
  total += 1;
  expect(total).toBe(10);
});
`;

/** The same steps in a function of the app's own. */
const longFunction = `function total(): number {
  let sum = 0;
  sum += 1;
  sum += 1;
  sum += 1;
  sum += 1;
  sum += 1;
  sum += 1;
  sum += 1;
  sum += 1;
  sum += 1;
  sum += 1;
  return sum;
}

export { total };
`;

rmSync(probeFolder, { force: true, recursive: true });
mkdirSync(probeFolder, { recursive: true });
writeFileSync(new URL("positions.browser.test.tsx", probeFolder), longTest);
writeFileSync(new URL("positions.test.tsx", probeFolder), longTest);
writeFileSync(new URL("trades.test.ts", probeFolder), longTest);
writeFileSync(new URL("total.ts", probeFolder), longFunction);
const found = [
  "positions.browser.test.tsx",
  "positions.test.tsx",
  "trades.test.ts",
  "total.ts",
].flatMap((name) => lintDiagnostics(`${folder}/${name}`));
const report = JSON.stringify(found, null, 2);

/** The rules reported on the probe file `name`, sorted. */
function rulesIn(name: string): string[] {
  return found
    .filter(({ filename }) => filename.endsWith(`${folder}/${name}`))
    .map(({ code }) => code)
    .toSorted();
}

afterAll(() => {
  rmSync(probeFolder, { force: true, recursive: true });
});

describe("the preset's lint of an app's tests", () => {
  test("passes a browser test named *.browser.test.tsx with no JSX, and holds no test to ten statements", () => {
    expect(rulesIn("positions.browser.test.tsx"), report).toStrictEqual([]);
    expect(rulesIn("trades.test.ts"), report).toStrictEqual([]);
  });

  test("still refuses any other .tsx file with no JSX, and a long function in the app's own code", () => {
    expect(rulesIn("positions.test.tsx"), report).toStrictEqual(["react(jsx-filename-extension)"]);
    expect(rulesIn("total.ts"), report).toStrictEqual(["eslint(max-statements)"]);
  });
});

describe(basisTest, () => {
  test.each(["src/pages/positions.browser.test.ts", "src/pages/positions.browser.test.tsx"])(
    "runs %s only with a browser, and leaves out no other test",
    async (file) => {
      const { exclude = [] } = await basisTest({ browser: false });
      expect(exclude.some((pattern) => path.matchesGlob(file, pattern))).toBe(true);
      expect(
        exclude.some((pattern) => path.matchesGlob("src/pages/positions.test.tsx", pattern)),
      ).toBe(false);
      const inChromium = await basisTest({ browser: true });
      expect(inChromium.exclude).toBeUndefined();
      expect(inChromium.browser?.enabled).toBe(true);
    },
  );
});
