/* How the preset's tasks name their scripts (src/preset/task-command.ts): by the short path through the app's own
 * node_modules where pnpm linked `@basis/ui` there, from a registry, a tarball or a workspace, since Vite+ echoes each
 * task's command before its output; by the absolute path, quoted, anywhere else. */

import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, describe, expect, test } from "vite-plus/test";

import { scriptArgument } from "#preset/task-command.ts";

const folder = mkdtempSync(path.join(tmpdir(), "basis-ui-task-command-"));

afterAll(() => {
  rmSync(folder, { force: true, recursive: true });
});

/** A package as pnpm's store holds it, with the built tasks' script, at a long path of its own. */
function storedPackage(): string {
  const stored = path.join(
    folder,
    "store/node_modules/.pnpm/@basis+ui@file+..+tarballs+basis-ui-0.1.0.tgz_@babel+runtime@8.1.5/node_modules/@basis/ui",
  );
  mkdirSync(path.join(stored, "dist/preset"), { recursive: true });
  writeFileSync(path.join(stored, "dist/preset/tasks.mjs"), "");
  return stored;
}

/** An app at `name`, with its package.json, its `node_modules/@basis/ui` linked to `target`, or copied there when
 * `target` is undefined. */
function appLinkedTo(name: string, target?: string): string {
  const app = path.join(folder, name);
  mkdirSync(path.join(app, "node_modules/@basis"), { recursive: true });
  writeFileSync(path.join(app, "package.json"), "{}\n");
  if (target === undefined) {
    mkdirSync(path.join(app, "node_modules/@basis/ui/dist/preset"), { recursive: true });
  } else {
    symlinkSync(target, path.join(app, "node_modules/@basis/ui"), "junction");
  }
  return app;
}

describe(scriptArgument, () => {
  const stored = storedPackage();
  const script = path.join(stored, "dist/preset/tasks.mjs");

  test("names the script through the app's node_modules where pnpm linked the package", () => {
    const app = appLinkedTo("linked", stored);
    expect(scriptArgument(script, app)).toBe("node_modules/@basis/ui/dist/preset/tasks.mjs");
  });

  test("names it so when vp run is called in a folder inside the app, where Vite+ still runs the task in its root", () => {
    const app = appLinkedTo("nested", stored);
    mkdirSync(path.join(app, "src/pages"), { recursive: true });
    expect(scriptArgument(script, path.join(app, "src/pages"))).toBe(
      "node_modules/@basis/ui/dist/preset/tasks.mjs",
    );
  });

  test("names it so in a workspace, whose link is to the package's folder", () => {
    const workspace = path.join(folder, "workspace/packages/ui");
    mkdirSync(path.join(workspace, "src/preset"), { recursive: true });
    writeFileSync(path.join(workspace, "src/preset/tasks.ts"), "");
    const app = appLinkedTo("workspace/packages/app", workspace);
    expect(scriptArgument(path.join(workspace, "src/preset/tasks.ts"), app)).toBe(
      "node_modules/@basis/ui/src/preset/tasks.ts",
    );
  });

  test("names it by its absolute path where the folder has no link to the package, or a copy of it", () => {
    expect(scriptArgument(script, path.join(folder, "store"))).toBe(`"${script}"`);
    expect(scriptArgument(script, appLinkedTo("copied"))).toBe(`"${script}"`);
  });

  test("names it by its absolute path where the app links another copy of the package", () => {
    const other = path.join(folder, "other");
    mkdirSync(other, { recursive: true });
    expect(scriptArgument(script, appLinkedTo("elsewhere", other))).toBe(`"${script}"`);
  });
});
