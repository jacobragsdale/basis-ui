/* What `vp run verify` makes of a tool that misbehaves: one that exits non-zero with a report that says nothing is
 * wrong, or a child that dies before it can say anything. Neither is ever a passing stage. The tools are fakes, a
 * `vite-plus` in a temporary app whose `vp` prints what the test gives it. What it reads of one that behaves: each
 * file `vp fmt` lists, a path with a space among them, and a JSON report among the lines a tool prints around it. */

import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { z } from "zod";

import { jsonIn } from "#preset/verify-json.ts";
import { inCi, lintFindings, withReportFile } from "#preset/verify-tools.ts";
import { verify } from "#preset/verify.ts";

/* Each test here starts Node on a task, the compiler, a build, a browser or vp, which a busy CI runner can make take
 * many seconds: a minute holds there, where Vitest's 5 s did not, and a test that hangs still fails. */
vi.setConfig({ testTimeout: 60_000 });

const roots: string[] = [];

afterEach(() => {
  vi.unstubAllEnvs();
  for (const root of roots.splice(0)) {
    rmSync(root, { force: true, recursive: true });
  }
});

/** An app whose `vp` is `script`, run by Node with the command's arguments. */
function appWithVp(script: string): string {
  const root = mkdtempSync(path.join(tmpdir(), "basis-ui-verify-tools-"));
  roots.push(root);
  const vitePlus = path.join(root, "node_modules/vite-plus");
  mkdirSync(path.join(vitePlus, "bin"), { recursive: true });
  writeFileSync(path.join(root, "package.json"), JSON.stringify({ name: "app" }));
  writeFileSync(
    path.join(vitePlus, "package.json"),
    JSON.stringify({ name: "vite-plus", version: "0.0.0" }),
  );
  writeFileSync(path.join(vitePlus, "bin/vp"), script);
  return root;
}

/** An app whose `vp` answers `vp fmt` with nothing and `vp lint` with `report` on stdout and exit `status`. */
function appWithLint(report: string, status: number): string {
  return appWithVp(
    `if (process.argv[2] === "lint") {\n  process.stdout.write(${JSON.stringify(report)});\n  process.stderr.write("the type-aware pass crashed\\n");\n  process.exitCode = ${String(status)};\n}\n`,
  );
}

describe(lintFindings, () => {
  test("a lint that exits non-zero with a report of no errors fails, saying it could not be read", () => {
    const root = appWithLint(JSON.stringify({ diagnostics: [] }), 1);
    expect(lintFindings(root).map(({ text }) => text)).toStrictEqual([
      'ERROR vp lint failed (exit 1) with no report to read, saying "the type-aware pass crashed": run vp lint to see its whole output, and fix what it says.',
    ]);
  });

  test("a lint that exits 0 with a report of warnings only passes", () => {
    const warning = { filename: "src/a.ts", message: "a warning", severity: "warning" };
    const root = appWithLint(JSON.stringify({ diagnostics: [warning] }), 0);
    expect(lintFindings(root)).toStrictEqual([]);
  });
});

describe("the lint stage's formatting", () => {
  test("names each file vp fmt would rewrite, a path with a space among them", () => {
    const listed = "src/a.ts\r\nsrc/trade notes/b c.ts\n\n";
    const root = appWithVp(
      `if (process.argv[2] === "fmt") {\n  process.stdout.write(${JSON.stringify(listed)});\n  process.exitCode = 1;\n} else {\n  process.stdout.write('{"diagnostics": []}');\n}\n`,
    );
    expect(lintFindings(root).map(({ file }) => file)).toStrictEqual([
      "src/a.ts",
      "src/trade notes/b c.ts",
    ]);
  });
});

describe(jsonIn, () => {
  const report = { diagnostics: [{ message: "a } and a { in a string", severity: "error" }] };
  const diagnostic = z.object({ message: z.string(), severity: z.string() });
  const reportSchema = z.object({ diagnostics: z.array(diagnostic) });
  const read = (text: string): unknown => {
    const found = jsonIn(text, reportSchema);
    return found.success ? found.data : undefined;
  };

  test.each([
    ["the report alone", JSON.stringify(report)],
    ["the report over several lines", JSON.stringify(report, undefined, 2)],
    ["a note before it on its line", `note: ${JSON.stringify(report)}`],
    [
      "a note before it that holds a {",
      `Using {config} from vite.config.ts\n${JSON.stringify(report)}`,
    ],
    ["a note before it with a { it never closes", `warning: { unread\n${JSON.stringify(report)}`],
    [
      "a note before it that holds an object",
      `options: {}\n${JSON.stringify(report, undefined, 2)}`,
    ],
    ["a line after it", `${JSON.stringify(report)}\nFinished in 12ms on 4 files {cached}.\n`],
  ])("reads the report from %s", (_name, text) => {
    expect(read(text)).toStrictEqual(report);
  });

  test.each([
    ["nothing", ""],
    ["no JSON", "the type-aware pass crashed {at src/a.ts}"],
    ["a report cut short", JSON.stringify(report).slice(0, -2)],
    ["a report over several lines cut short", JSON.stringify(report, undefined, 2).slice(0, -4)],
  ])("reads no report from %s", (_name, text) => {
    expect(read(text)).toBeUndefined();
  });
});

describe("the client stage", () => {
  test("fails when the client check's child dies before it says anything", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "basis-ui-verify-client-"));
    roots.push(root);
    // The child cannot start, as with a bad NODE_OPTIONS on a desktop.
    vi.stubEnv("NODE_OPTIONS", `--require=${path.join(root, "missing.cjs")}`);
    const { failed, text } = await verify(root, ["--stage", "client"]);
    expect(failed).toBe(true);
    expect(text).toMatch(/^ERROR vp run client-check failed \(exit 1\) with no report to read/mu);
  });
});

describe(withReportFile, () => {
  test.skipIf(process.platform === "win32")(
    "returns what the tool reported though its folder cannot be removed, as when a scanner holds a file",
    () => {
      let locked = "";
      const result = withReportFile("report.json", (file) => {
        // A folder of the report's that refuses to be emptied, as a file a virus scanner holds open does on Windows.
        locked = path.join(path.dirname(file), "held");
        mkdirSync(locked);
        writeFileSync(path.join(locked, "open.txt"), "");
        chmodSync(locked, 0o500);
        return "the report";
      });
      chmodSync(locked, 0o700);
      rmSync(path.dirname(locked), { force: true, recursive: true });
      expect(result).toBe("the report");
    },
  );
});

describe(inCi, () => {
  test.each([
    [{}, false],
    [{ CI: "" }, false],
    [{ CI: "false" }, false],
    [{ CI: "0" }, false],
    [{ CI: "true" }, true],
    [{ CI: "1" }, true],
    [{ TF_BUILD: "True" }, true],
  ])("reads %j as %s", (env, expected) => {
    expect(inCi(env)).toBe(expected);
  });
});
