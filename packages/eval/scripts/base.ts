/* Makes the base app every trial starts from, for the checkout's commit:
 *
 *   node scripts/base.ts [--force]      or   vp run @basis/eval#base [-- --force]
 *
 * It builds @basis/ui and @basis/parallax from this checkout, packs them and @basis/create into
 * $BASIS_UI_EVALS/tarballs/COMMIT/, and makes an app at $BASIS_UI_EVALS/base/COMMIT/ as a developer does, with
 * `vp dlx` of the packed @basis/create, as packages/create/scripts/prove.ts does. Then it lays base/ over the app: a
 * small fixed-income API of its own in place of the template's sample (trades, bonds, positions and desks), its
 * fixtures, an Arrow fixture of 1,000 positions, three pages and an AGENTS.md that reads as a real app's. It installs the
 * app from the tarballs, generates the client, commits through the app's hook, and runs `vp run verify`, whose pass is
 * what makes the base: only then is BASE/COMMIT.json written, which `trial` reads. Rust builds take
 * CARGO_BUILD_JOBS=1 unless set, and CARGO_TARGET_DIR as the environment gives it. */

import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import {
  EvalError,
  appEnvironment,
  appName,
  baseOf,
  checkoutIsDirty,
  evalPackage,
  evalsRoot,
  repo,
  run,
  runMain,
  shortCommit,
} from "./common.ts";
import type { BaseManifest } from "./common.ts";
import { positionsStream } from "./positions.ts";

const millisecondsInSecond = 1000;
const recordedAt = "2026-12-04T21:00:00Z";
/** The managed block of AGENTS.md, which `vp run sync` writes and the base keeps as the template has it. */
const managedStart = "<!-- basis-ui:begin";

interface Work {
  readonly commit: string;
  readonly tarballs: string;
  readonly pnpmfile: string;
  readonly app: string;
  readonly env: NodeJS.ProcessEnv;
}

function say(line: string): void {
  process.stdout.write(`${line}\n`);
}

/** Builds both packages in the checkout, as an app receives them. */
function build(): void {
  const env = { ...process.env, CARGO_BUILD_JOBS: process.env["CARGO_BUILD_JOBS"] ?? "1" };
  for (const name of ["ui", "parallax"]) {
    say(`== build @basis/${name}`);
    run(["vp", "run", `@basis/${name}#build`], { cwd: repo, env });
  }
}

/** Packs @basis/ui, @basis/parallax and @basis/create into the commit's tarballs folder, anew. */
function pack(tarballs: string): void {
  rmSync(tarballs, { force: true, recursive: true });
  mkdirSync(tarballs, { recursive: true });
  for (const name of ["ui", "parallax", "create"]) {
    run(["vp", "pm", "pack", "--pack-destination", tarballs], {
      cwd: path.join(repo, "packages", name),
      quiet: true,
    });
    say(`Packed @basis/${name}.`);
  }
}

function tarball(tarballs: string, name: string): string {
  const file = readdirSync(tarballs).find((entry) => entry.startsWith(`basis-${name}-`));
  if (file === undefined) {
    throw new EvalError(`ERROR ${tarballs} holds no basis-${name}-*.tgz: run base again.`);
  }
  return path.join(tarballs, file);
}

/** A pnpmfile beside the tarballs that installs both packages from them wherever they are named, as prove.ts's does.
 * A trial's environment names it too, so the agent's own `vp install` installs the same packages. */
function writePnpmfile(tarballs: string, pnpmfile: string): void {
  const files = Object.fromEntries(
    ["ui", "parallax"].map((name) => [`@basis/${name}`, `file:${tarball(tarballs, name)}`]),
  );
  writeFileSync(
    pnpmfile,
    `const tarballs = ${JSON.stringify(files)};
function readPackage(pkg) {
  for (const field of ["dependencies", "devDependencies"]) {
    for (const name of Object.keys(tarballs)) {
      if (pkg[field]?.[name] !== undefined) pkg[field][name] = tarballs[name];
    }
  }
  return pkg;
}
module.exports = { hooks: { readPackage } };
`,
  );
}

/** The app, made by the packed @basis/create in a staging folder and moved to the base's place before its install. */
function makeApp(work: Work): void {
  const staging = `${work.app}.staging`;
  rmSync(staging, { force: true, recursive: true });
  mkdirSync(staging, { recursive: true });
  run(["vp", "dlx", tarball(work.tarballs, "create"), appName], { cwd: staging, env: work.env });
  renameSync(path.join(staging, appName), work.app);
  rmSync(staging, { force: true, recursive: true });
}

/** The template's AGENTS.md with its opening sections replaced by the base app's own, its managed block kept. */
function mergeAgents(app: string): void {
  const file = path.join(app, "AGENTS.md");
  const template = readFileSync(file, "utf8");
  const block = template.slice(template.indexOf(managedStart));
  const own = readFileSync(path.join(evalPackage, "base", "AGENTS.md"), "utf8");
  writeFileSync(file, `${own.trimEnd()}\n\n${block}`);
}

/** The Arrow fixture of `GET /positions`, its stream in base64 as the record format holds a binary body. */
function writePositionsFixture(app: string): void {
  const fixture = {
    format: "basis-ui-fixture/1",
    operation_id: "positions",
    recorded_at: recordedAt,
    request: { method: "GET", path: "/positions" },
    response: {
      body_base64: Buffer.from(positionsStream()).toString("base64"),
      media_type: "application/vnd.apache.arrow.stream",
      status: 200,
    },
  };
  writeFileSync(
    path.join(app, "fixtures", "positions.json"),
    `${JSON.stringify(fixture, undefined, 2)}\n`,
  );
}

/** The template's sample API out, and base/ laid over the app in its place. */
function layBase(app: string): void {
  rmSync(path.join(app, "src", "sample"), { force: true, recursive: true });
  for (const file of readdirSync(path.join(app, "fixtures"))) {
    if (file.startsWith("sample-")) {
      rmSync(path.join(app, "fixtures", file));
    }
  }
  cpSync(path.join(evalPackage, "base"), app, {
    filter: (source) => path.basename(source) !== "AGENTS.md",
    recursive: true,
  });
  mergeAgents(app);
  writePositionsFixture(app);
  const page = path.join(app, "index.html");
  writeFileSync(
    page,
    readFileSync(page, "utf8").replace(/<title>[^<]*<\/title>/u, "<title>Desk UI</title>"),
  );
}

function git(work: Work, ...args: readonly string[]): void {
  const identity = ["-c", "user.name=Eval", "-c", "user.email=eval@example.com"];
  run(["git", ...identity, ...args], { cwd: work.app, env: work.env });
}

const stages: readonly { readonly name: string; readonly run: (work: Work) => void }[] = [
  { name: "make", run: makeApp },
  {
    name: "lay",
    run: (work) => {
      layBase(work.app);
    },
  },
  {
    name: "install",
    run: (work) => {
      run(["vp", "install", "--no-frozen-lockfile"], { cwd: work.app, env: work.env });
    },
  },
  {
    name: "client",
    run: (work) => {
      run(["vp", "run", "client-pull"], { cwd: work.app, env: work.env });
    },
  },
  {
    name: "commit",
    run: (work) => {
      git(work, "add", "--all");
      // Through the app's commit hook: vp staged, then verify's fast stages.
      git(work, "commit", "--quiet", "--message", "The desk UI, on its API's v1.0.0");
    },
  },
  {
    name: "verify",
    run: (work) => {
      run(["vp", "run", "verify"], { cwd: work.app, env: work.env });
    },
  },
];

function seconds(since: number): number {
  return Math.round((performance.now() - since) / millisecondsInSecond);
}

/** The packages built and packed for `commit`, and the work of making its app at `app`. */
function prepare(commit: string, app: string, manifest: string): Work {
  rmSync(manifest, { force: true });
  rmSync(app, { force: true, recursive: true });
  mkdirSync(path.dirname(app), { recursive: true });
  build();
  const tarballs = path.join(evalsRoot(), "tarballs", commit);
  pack(tarballs);
  const pnpmfile = path.join(tarballs, "pnpmfile.cjs");
  writePnpmfile(tarballs, pnpmfile);
  return { app, commit, env: appEnvironment(pnpmfile), pnpmfile, tarballs };
}

function runStages(work: Work): void {
  for (const stage of stages) {
    const at = performance.now();
    say(`\n== ${stage.name}`);
    stage.run(work);
    say(`== ${stage.name} passed in ${String(seconds(at))} s`);
  }
}

/** Writes the manifest, last, so a base app without one is known to be unfinished. */
function writeManifest(work: Work, manifest: string, started: number): number {
  const made: BaseManifest = {
    commit: work.commit,
    dirty: checkoutIsDirty(),
    made: new Date().toISOString(),
    pnpmfile: work.pnpmfile,
    seconds: seconds(started),
    tarballs: work.tarballs,
  };
  writeFileSync(manifest, `${JSON.stringify(made, undefined, 2)}\n`);
  return made.seconds;
}

function main(): void {
  const started = performance.now();
  const commit = shortCommit();
  const { app, manifest } = baseOf(commit);
  if (existsSync(manifest) && !process.argv.includes("--force")) {
    say(
      `The base app for ${commit} is made already, at ${app}; run base -- --force to make it again.`,
    );
    return;
  }
  const work = prepare(commit, app, manifest);
  runStages(work);
  const took = writeManifest(work, manifest, started);
  say(`\nMade the base app for ${commit} at ${app} in ${String(took)} s.`);
}

await runMain(main);
