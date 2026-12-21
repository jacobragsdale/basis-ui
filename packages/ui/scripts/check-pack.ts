/* The build task made dist. Run vp pack directly for the second build so a cache hit cannot compare the first
 * build with itself. Compare the core here so the check needs neither Rust nor a browser. */
import { execFileSync } from "node:child_process";
import { hash } from "node:crypto";
import { readFileSync } from "node:fs";

import { filesUnder } from "#preset/files.ts";
import { runTask, TaskError } from "#preset/task-error.ts";

function snapshot(): ReadonlyMap<string, string> {
  const files = filesUnder(process.cwd(), "dist");
  if (files.length === 0) {
    throw new TaskError("ERROR dist is empty. Run vp run @basis/ui#build and check its output.");
  }
  return new Map(files.map((file) => [file, hash("sha512", readFileSync(file))]));
}

await runTask("vp run @basis/ui#check-pack", () => {
  const first = snapshot();
  execFileSync("vp", ["pack"], { stdio: "inherit" });
  const second = snapshot();
  const files = new Set([...first.keys(), ...second.keys()]);
  const differences = [...files].filter((file) => first.get(file) !== second.get(file));
  if (differences.length > 0) {
    throw new TaskError(
      differences
        .map((file) => `ERROR ${file} differs between builds. Check its inputs and import order.`)
        .join("\n"),
    );
  }
  return `Both builds wrote the same ${String(files.size)} files. SHA512 of the file hashes ${hash("sha512", JSON.stringify([...first]))}`;
});
