/* `vp run budget`: the budgets it reads from the preset's arguments, the line it prints for each route, the `ERROR`
 * line for a route over its budget, naming its largest files and what grew since it last passed, and the budget a
 * route without one is held to; and, in the preset's headless Chromium, what it counts as a route's weight: every
 * script and stylesheet the page asks for once it shows, signed in and answered from the app's fixtures, lazy chunks and
 * workers included, gzipped; and the ERROR line of a route whose page never shows. */

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

import { afterAll, describe, expect, test, vi } from "vite-plus/test";

import { budgetArgs, budgetOf } from "#preset/budget-options.ts";
import { budgetRecordPath } from "#preset/budget-record.ts";
import { fileFor } from "#preset/budget-serve.ts";
import { budgetTask } from "#preset/budget.ts";
import { basisPreset } from "#preset/index.ts";

/* Each test here starts Node on a task, the compiler, a build, a browser or vp, which a busy CI runner can make take
 * many seconds: a minute holds there, where Vitest's 5 s did not, and a test that hangs still fails. */
vi.setConfig({ testTimeout: 60_000 });

const example = 'basisPreset({ budget: { "/": { css: 30, js: 180 } } })';

describe(budgetOf, () => {
  test("reads back the arguments the preset writes for each route", () => {
    const budget = { "/": { css: 25, js: 180 }, "/bonds/US91282CRF04": { css: 25.5, js: 210 } };
    expect(budgetArgs(budget)).toStrictEqual(["/=180,25", "/bonds/US91282CRF04=210,25.5"]);
    expect(budgetOf(budgetArgs(budget))).toStrictEqual(budget);
  });

  test("the preset's task builds, then weighs the routes its budget names", () => {
    const task = basisPreset({ budget: { "/": { css: 30, js: 180 } } }).run?.tasks?.["budget"];
    expect(task).toMatchObject({
      cache: false,
      command: ["vp build", expect.stringMatching(/tasks\.ts" budget "\/=180,30"$/u)],
    });
  });

  test.each([
    [
      [],
      `ERROR vp run budget has no routes to weigh: give each route a budget in vite.config.ts, as ${example}, in kilobytes gzipped.`,
    ],
    [
      ["positions=180,25"],
      `ERROR the budget's route positions does not start with /: name each route by its path, as ${example} in vite.config.ts.`,
    ],
    [
      ["/=180"],
      `ERROR the budget for / requires positive JS and CSS kilobytes and optional nonnegative WASM kilobytes: give it as ${example} in vite.config.ts.`,
    ],
    [
      ["/=180,0"],
      `ERROR the budget for / requires positive JS and CSS kilobytes and optional nonnegative WASM kilobytes: give it as ${example} in vite.config.ts.`,
    ],
    [
      ["/=180,25,3,4"],
      `ERROR the budget for / requires positive JS and CSS kilobytes and optional nonnegative WASM kilobytes: give it as ${example} in vite.config.ts.`,
    ],
  ])("refuses %j with the fix", (args, message) => {
    expect(() => budgetOf(args)).toThrow(message);
  });
});

describe(fileFor, () => {
  const dist = path.join(tmpdir(), "basis-ui-budget-files");
  mkdirSync(path.join(dist, "assets"), { recursive: true });
  writeFileSync(path.join(dist, "index.html"), "");
  writeFileSync(path.join(dist, "assets/main.js"), "");
  afterAll(() => {
    rmSync(dist, { force: true, recursive: true });
  });

  test("serves a built file, index.html for a route, and nothing for /api, a missing file or a path out of dist", () => {
    expect(fileFor(dist, "/assets/main.js?v=1")).toBe(path.join(dist, "assets/main.js"));
    expect(fileFor(dist, "/bonds/US91282CRF04")).toBe(path.join(dist, "index.html"));
    expect(fileFor(dist, "/api/positions")).toBeUndefined();
    expect(fileFor(dist, "/assets/gone.js")).toBeUndefined();
    expect(fileFor(dist, "/../../etc/passwd.txt")).toBeUndefined();
  });
});

/* A build of an entry that, as an app's does, signs in at another origin, asks `/api` for its data, and only then loads
 * its page's lazy chunk and a worker and makes its router, from `routes.json`, resolved; a chunk nothing loads. On
 * `/broken` its route ends in an error, and on `/stuck` it makes no router. The entry is large enough for `vp build` to
 * have written a `.gz` beside it, which the task reads rather than gzipping it again; the others it gzips. */
const entry = `const token = await fetch("https://sign-in.example.invalid/token", { credentials: "include" }).then((answer) => answer.text(), () => "");
const user = JSON.parse(atob(token.split(".")[1] ?? "") || "{}").sub;
const data = await fetch("/api/positions");
const routes = await (await fetch("/routes.json")).json();
const failed = location.pathname === "/broken";
if (user === "budget" && data.ok && location.pathname !== "/stuck") {
  if (!failed) {
    new Worker("/assets/worker-CcCcCcCc.js" + (location.pathname === "/analytics" ? "?load" : ""));
    await import("/assets/lazy-BbBbBbBb.js");
  }
  self.__TSR_ROUTER__ = { routesByPath: routes, state: { status: "idle", resolvedLocation: {}, matches: [{ routeId: "/positions", status: failed ? "error" : "success" }] } };
}
console.log("${"entry ".repeat(400)}");
`;
const built: Readonly<Record<string, string>> = {
  "assets/entry-AaAaAaAa.js": entry,
  "assets/engine-FfFfFfFf.wasm": "binary".repeat(200),
  "assets/lazy-BbBbBbBb.js": `export const lazy = "${"lazy ".repeat(50)}";\n`,
  "assets/never-DdDdDdDd.js": `export const never = "${"never ".repeat(500)}";\n`,
  "assets/style-EeEeEeEe.css": `body { color: red; }\n${".a { margin: 0; }\n".repeat(30)}`,
  "assets/worker-CcCcCcCc.js": `if (self.location.search) fetch("/assets/engine-FfFfFfFf.wasm"); postMessage("${"worker ".repeat(20)}");\n`,
  "index.html": `<!doctype html><html><head><link rel="stylesheet" href="/assets/style-EeEeEeEe.css"></head><body><h1>Positions</h1><script type="module" src="/assets/entry-AaAaAaAa.js"></script></body></html>`,
  "routes.json": JSON.stringify({ "/positions": {} }),
};
// A `.gz` that differs from what gzipping the entry gives, so the test sees which the task counted.
const writtenGz = Buffer.concat([gzipSync(entry, { level: 9 }), Buffer.alloc(7)]);

/** A fixture of `GET path`, as fixture mode reads one. */
function fixture(route: string, body: unknown): string {
  return JSON.stringify({
    format: "basis-ui-fixture/1",
    operation_id: "op",
    recorded_at: "2026-12-05T00:00:00Z",
    request: { method: "GET", path: route },
    response: { body, media_type: "application/json", status: 200 },
  });
}

/** An app's root holding `built` in its dist/, with the entry's `.gz`, and the fixture its page asks for. */
function appWithBuild(): string {
  const root = mkdtempSync(path.join(tmpdir(), "basis-ui-budget-"));
  for (const [file, contents] of Object.entries(built)) {
    mkdirSync(path.dirname(path.join(root, "dist", file)), { recursive: true });
    writeFileSync(path.join(root, "dist", file), contents);
  }
  writeFileSync(path.join(root, "dist/assets/entry-AaAaAaAa.js.gz"), writtenGz);
  mkdirSync(path.join(root, "fixtures"));
  writeFileSync(path.join(root, "fixtures/positions.json"), fixture("/positions", []));
  return root;
}

function gzipped(file: string): number {
  return gzipSync(built[file] ?? "", { level: 9 }).length;
}

function kilobytes(bytes: number): string {
  return (bytes / 1000).toFixed(1);
}

describe(budgetTask, () => {
  const root = appWithBuild();
  afterAll(() => {
    rmSync(root, { force: true, recursive: true });
  });

  test("weighs what the route loads signed in, its data answered from fixtures/: the entry by its .gz, its lazy chunk and worker gzipped, never what it does not load", async () => {
    const js =
      writtenGz.length + gzipped("assets/lazy-BbBbBbBb.js") + gzipped("assets/worker-CcCcCcCc.js");
    const css = gzipped("assets/style-EeEeEeEe.css");
    expect(await budgetTask(root, ["/positions=1,1"])).toBe(
      `/positions  JS ${kilobytes(js)} of 1 kB, CSS ${kilobytes(css)} of 1 kB, gzipped`,
    );
  });

  test("a worker's wasm needs an explicit allowance", async () => {
    await expect(budgetTask(root, ["/analytics=1,1"])).rejects.toThrow(
      "WebAssembly gzipped, over its budget of 0 kB",
    );
    const budget = { "/analytics": { js: 1, css: 1, wasm: 1 } };
    expect(budgetOf(budgetArgs(budget))).toEqual(budget);
    expect(await budgetTask(root, budgetArgs(budget))).toContain("WASM");
  });

  test("fails with an ERROR line for a route over its budget, naming its largest scripts and what grew since it passed", async () => {
    await budgetTask(root, ["/positions=1,1"]);
    expect(existsSync(path.join(root, budgetRecordPath))).toBe(true);
    writeFileSync(
      path.join(root, "dist/assets/lazy-BbBbBbBb.js"),
      `export const lazy = "${Array.from({ length: 400 })
        .map((_item, index) => String(index * 7919))
        .join(" ")}";\n`,
    );
    await expect(budgetTask(root, ["/positions=0.1,1"])).rejects.toThrow(
      /^ERROR \/positions loads \d+\.\d kB of JavaScript gzipped, over its budget of 0\.1 kB; its largest scripts are assets\/lazy-BbBbBbBb\.js [\d.]+ kB, assets\/entry-AaAaAaAa\.js [\d.]+ kB \(the entry, which every route loads\) and assets\/worker-CcCcCcCc\.js [\d.]+ kB; since it last passed, on \d{4}-\d{2}-\d{2}, assets\/lazy-\*\.js grew [\d.]+ kB: load what /u,
    );
  });

  test("fails, rather than weighing what loads before the page, when the route's page never shows", async () => {
    await expect(budgetTask(root, ["/broken=1,1"])).rejects.toThrow(
      'ERROR /broken never showed its page, since its route /positions ended in error; the page shows "Positions": make it open in vp run shot /broken, then run vp run budget again.',
    );
  });

  test("weighs each route of the router the budget does not name, against the largest it gives", async () => {
    const app = appWithBuild();
    writeFileSync(
      path.join(app, "dist/routes.json"),
      JSON.stringify({ "/bonds/$id": {}, "/desks/$desk": {}, "/positions": {}, "/trades": {} }),
    );
    writeFileSync(path.join(app, "fixtures/bond.json"), fixture("/bonds/US1", {}));
    const failure = await budgetTask(app, ["/positions=1,2"]).then(
      () => "",
      (error: unknown) => (error instanceof Error ? error.message : ""),
    );
    rmSync(app, { force: true, recursive: true });
    const lines = failure.split("\n");
    expect(lines.map((line) => line.split(" ")[0])).toStrictEqual([
      "/positions",
      "/bonds/US1",
      "/trades",
      "ERROR",
    ]);
    expect(lines[2]).toMatch(
      /^\/trades {5}JS [\d.]+ of 1 kB, CSS [\d.]+ of 2 kB, gzipped, by the app's largest budget, as it has none of its own$/u,
    );
    expect(lines[3]).toBe(
      'ERROR /desks/$desk has no budget, and no fixture in fixtures/ gives its parameter a value, so it was not weighed: give one of its pages a budget in vite.config.ts, as "/desks/VALUE": { css: 30, js: 300 }, with the kilobytes it may load.',
    );
  });

  test("fails with the fix when there is no build", async () => {
    await expect(budgetTask(path.join(root, "nothing"), ["/=180,25"])).rejects.toThrow(
      "ERROR dist/index.html is missing, so there is no build to weigh: run vp build, then vp run budget again.",
    );
  });

  test("ends, with the fix, when Chromium cannot start, rather than holding its server open", () => {
    const script = fileURLToPath(new URL("../src/preset/tasks.ts", import.meta.url));
    const browsers = mkdtempSync(path.join(tmpdir(), "basis-ui-no-browsers-"));
    const ran = spawnSync(process.execPath, [script, "budget", "/=180,25"], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: browsers },
      timeout: 30_000,
    });
    rmSync(browsers, { force: true, recursive: true });
    expect({ signal: ran.signal, status: ran.status }).toStrictEqual({ signal: null, status: 1 });
    expect(ran.stderr).toMatch(/^ERROR Playwright [\d.]+.s Chromium is not installed: run /u);
  });
});
