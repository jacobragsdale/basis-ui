/* `vp run verify` formats each file `vp fmt` would rewrite before its lint stage, and names them in one line, since
 * formatting needs no judgment; in CI, and with `--no-format`, as the hooks run it, it writes nothing, and a file not
 * formatted fails, as a commit not formatted. The app is a copy of packages/example. */

import { readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, test, vi } from "vite-plus/test";
import { appTimeout, exampleApp, reportOf, runIn, runWith } from "./verify-app.ts";

vi.setConfig({ testTimeout: appTimeout });

const unformatted = "export const spaced   =  { a:1 }\n";
const formatted = "export const spaced = { a: 1 };\n";

let root = "";
let file = "";

beforeAll(async () => {
  root = await exampleApp();
  file = path.join(root, "src/spaced.ts");
});

afterAll(() => {
  rmSync(root, { force: true, recursive: true });
});

describe("vp run verify's formatting", () => {
  test("formats a file vp fmt would rewrite before the lint stage, and names it in one line", async () => {
    writeFileSync(file, unformatted);
    const run = await runIn(root, "verify", "--stage", "lint");
    expect(run.status).toBe(0);
    expect(run.stdout.split("\n")[0]).toBe("Formatted 1 file: src/spaced.ts.");
    expect(readFileSync(file, "utf8")).toBe(formatted);
  });

  test("with --json, names them on stderr, so the report stays the one line on stdout", async () => {
    writeFileSync(file, unformatted);
    const run = await runIn(root, "verify", "--stage", "lint", "--json");
    expect(run.stderr).toBe("Formatted 1 file: src/spaced.ts.\n");
    expect(reportOf(run).ok).toBe(true);
  });

  test("formats nothing when the lint stage does not run", async () => {
    writeFileSync(file, unformatted);
    const run = await runIn(root, "verify", "--stage", "suppressions");
    expect(run.stdout).not.toContain("Formatted");
    expect(readFileSync(file, "utf8")).toBe(unformatted);
  });

  test.each([
    ["in CI", { CI: "true" }, []],
    ["in Azure Pipelines", { TF_BUILD: "True" }, []],
    ["with --no-format, as the hooks run it", {}, ["--no-format"]],
  ])("%s, formats nothing and fails, as a commit not formatted", async (_name, env, flags) => {
    writeFileSync(file, unformatted);
    const run = await runWith(env, root, "verify", ...flags, "--stage", "lint");
    expect(run.status).toBe(1);
    expect(run.stdout).toContain(
      "ERROR src/spaced.ts: the file is not formatted as vp fmt writes it: run vp check --fix, which formats it as the commit hook's vp staged does, and commit the change.",
    );
    expect(readFileSync(file, "utf8")).toBe(unformatted);
  });
});
