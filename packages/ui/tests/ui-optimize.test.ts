/* `vp dev` bundles `@basis/ui` again once a new build of it is linked, which Vite's own cache does not notice. */

import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { resolveConfig } from "vite-plus";
import { afterEach, expect, test } from "vite-plus/test";

import { uiOptimizeDepsPlugin } from "#preset/ui-optimize.ts";

const app = mkdtempSync(path.join(tmpdir(), "ui-optimize-"));
const built = "node_modules/@basis/ui/dist/index.mjs";
const bundled = "node_modules/.vite/deps/_metadata.json";

afterEach(() => {
  rmSync(app, { force: true, recursive: true });
});

/** Writes an app whose files were last written at these times, in seconds. */
function writeApp(times: Readonly<Record<string, number>>): void {
  const files = { ...times, "node_modules/@basis/ui/package.json": 1, "package.json": 1 };
  for (const [file, seconds] of Object.entries(files)) {
    const at = path.join(app, file);
    mkdirSync(path.dirname(at), { recursive: true });
    writeFileSync(at, file.endsWith("package.json") ? '{"name":"app","version":"1.0.0"}' : "");
    utimesSync(at, seconds, seconds);
  }
}

/** Whether `vp dev` in the app would bundle its dependencies again. */
async function bundlesAgain(): Promise<boolean> {
  const config = await resolveConfig(
    { configFile: false, plugins: [uiOptimizeDepsPlugin()], root: app },
    "serve",
    "development",
  );
  return config.optimizeDeps.force === true;
}

test("bundles again after a new build of @basis/ui", async () => {
  writeApp({ [built]: 200, [bundled]: 100 });
  expect(await bundlesAgain()).toBe(true);
});

test("keeps the bundle that is newer than the build, and a first run needs no force", async () => {
  writeApp({ [built]: 100, [bundled]: 200 });
  expect(await bundlesAgain()).toBe(false);
  rmSync(path.join(app, "node_modules/.vite"), { recursive: true });
  expect(await bundlesAgain()).toBe(false);
});
