/* Checks the package as an app installs it: packs the tarball, installs it in a copy of the showcase outside the
 * workspace, and checks, tests and builds that. In the workspace the showcase reads the package's sources and shares
 * its dependencies, which hides a file the tarball leaves out, a wrong published export or a missing dependency. */
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { runTask, TaskError } from "#preset/task-error.ts";

const ui = path.resolve(import.meta.dirname, "..");
const repo = path.resolve(ui, "../..");
const showcase = path.join(repo, "packages/showcase");
const tarball = "basis-ui.tgz";

function run(folder: string, ...args: string[]): void {
  execFileSync("vp", args, { cwd: folder, stdio: "inherit" });
}

/** Copies the showcase's files in git, and the workspace's versions, into `app`, which takes the tarball. */
function copyShowcase(app: string): void {
  const files = execFileSync("git", ["ls-files", "-z"], { cwd: showcase, encoding: "utf8" });
  for (const file of files.split("\0").filter((name) => name !== "")) {
    cpSync(path.join(showcase, file), path.join(app, file));
  }
  const manifest = path.join(app, "package.json");
  const written = readFileSync(manifest, "utf8");
  writeFileSync(
    manifest,
    written.replace('"@basis/ui": "workspace:*"', `"@basis/ui": "file:./${tarball}"`),
  );
  const workspace = readFileSync(path.join(repo, "pnpm-workspace.yaml"), "utf8");
  writeFileSync(
    path.join(app, "pnpm-workspace.yaml"),
    workspace.replace("packages:\n  - packages/*\n", ""),
  );
}

await runTask("vp run @basis/ui#check-install", () => {
  if (!existsSync(path.join(ui, "analytics/index.mjs"))) {
    throw new TaskError(
      "ERROR packages/ui/analytics is not built, and the tarball holds it. Run vp run @basis/parallax#build.",
    );
  }
  const app = mkdtempSync(path.join(tmpdir(), "basis-ui-install-"));
  try {
    copyShowcase(app);
    // The package as built: its prepack script would build the engine again.
    run(ui, "pm", "pack", "--out", path.join(app, tarball), "--", "--ignore-scripts");
    run(app, "install", "--no-frozen-lockfile", "--prefer-offline");
    run(app, "check", "--no-fmt");
    run(app, "test", "run");
    run(app, "build");
  } finally {
    rmSync(app, { force: true, recursive: true });
  }
  return "The showcase checks, passes its tests and builds on the packed tarball.";
});
