/* The guides an app's agent reads say only what is there: each name imported from @basis/ui exists, each `vp run` task
 * is one the preset or the workspace gives, each link and heading resolves, and the set-up installs the versions this
 * repo is tested with. The packages' own sources and error messages are held to the same commands. */

import { existsSync, globSync, readFileSync } from "node:fs";
import path from "node:path";

import { expect, test } from "vite-plus/test";
import { z } from "zod";

import { basisPreset } from "#preset/index.ts";

const repo = path.resolve(import.meta.dirname, "../../..");
const guides = [
  "README.md",
  "AGENTS.md",
  "packages/ui/README.md",
  "packages/ui/CONTRIBUTING.md",
  "packages/parallax/README.md",
  "packages/parallax/CONTRIBUTING.md",
  "packages/parallax/docs/design.md",
  "packages/showcase/AGENTS.md",
  ...globSync("docs/**/*.md", { cwd: repo }),
];
const sources = globSync(
  ["packages/ui/src/**/*.{ts,tsx,css}", "packages/parallax/src/**/*.{ts,tsx}"],
  {
    cwd: repo,
    exclude: ["packages/parallax/src/proto/**"],
  },
);

function read(file: string): string {
  return readFileSync(path.join(repo, file), "utf8");
}

/** The module each import path of `@basis/ui` is built from. */
const entries: Readonly<Record<string, string>> = {
  "@basis/ui": "packages/ui/src/index.ts",
  "@basis/ui/analytics": "packages/parallax/src/index.ts",
  "@basis/ui/analytics/internals": "packages/parallax/src/internals.ts",
  "@basis/ui/editor": "packages/ui/src/editor/index.ts",
  "@basis/ui/fixtures": "packages/ui/src/fixtures/index.ts",
  "@basis/ui/markdown": "packages/ui/src/markdown/index.ts",
  "@basis/ui/mutator": "packages/ui/src/api/mutator.ts",
  "@basis/ui/numbers": "packages/ui/src/numbers/index.ts",
  "@basis/ui/orval": "packages/ui/src/preset/orval.ts",
  "@basis/ui/preset": "packages/ui/src/preset/index.ts",
  "@basis/ui/testing": "packages/ui/src/testing/index.ts",
  "@basis/ui/utils": "packages/ui/src/utils/index.ts",
};

/** The names in an export or import list, by what the other side calls them. */
function namesIn(list: string, side: "from" | "to"): string[] {
  return list
    .replaceAll(/\/\*[\s\S]*?\*\/|\/\/.*$/gmu, "")
    .split(",")
    .map((part) => part.trim().replace(/^type\s+/u, ""))
    .filter((part) => part !== "")
    .map((part) => part.split(/\s+as\s+/u).at(side === "from" ? 0 : -1) ?? part);
}

/** Every name a module exports, types among them. */
function exportsOf(file: string): ReadonlySet<string> {
  const text = read(file);
  return new Set([
    ...[...text.matchAll(/export\s+(?:type\s+)?\{(?<list>[^}]*)\}/gu)].flatMap((match) =>
      namesIn(match.groups?.["list"] ?? "", "to"),
    ),
    ...[...text.matchAll(/export\s+(?:const|function|class|type|interface)\s+(?<name>\w+)/gu)].map(
      (match) => match.groups?.["name"] ?? "",
    ),
  ]);
}

/** What `file` imports from `@basis/ui` that is not there. */
function missingImports(file: string): string[] {
  const imports = /import\s+(?:type\s+)?\{(?<list>[^}]*)\}\s*from\s*"(?<from>@basis\/[^"]+)"/gu;
  return [...read(file).matchAll(imports)].flatMap((match) => {
    const from = match.groups?.["from"] ?? "";
    const entry = entries[from];
    if (entry === undefined) {
      return [`${file}: no module ${from}`];
    }
    const exported = exportsOf(entry);
    return namesIn(match.groups?.["list"] ?? "", "from")
      .filter((name) => !exported.has(name))
      .map((name) => `${file}: ${from} exports no ${name}`);
  });
}

/** The tasks `vp run NAME` finds in an app on the preset, and those of this repo's own packages. */
const appTasks = new Set(Object.keys(basisPreset().run?.tasks ?? {}));

/** Each `vp run` command `file` names that runs nothing. */
function missingTasks(file: string): string[] {
  return [...read(file).matchAll(/vp run (?<task>[@\w][@\w/#-]*)/gu)]
    .map((match) => match.groups?.["task"] ?? "")
    .filter((task) => !task.includes("#") && !appTasks.has(task))
    .map((task) => `${file}: no task vp run ${task}`);
}

/** A heading's anchor, as GitHub makes it. */
function anchorOf(heading: string): string {
  return heading
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}\s_-]/gu, "")
    .trim()
    .replaceAll(/\s/gu, "-");
}

function anchorsOf(file: string): ReadonlySet<string> {
  return new Set(
    [...read(file).matchAll(/^#+\s+(?<text>.+)$/gmu)].map((match) =>
      anchorOf(match.groups?.["text"] ?? ""),
    ),
  );
}

/** What Parallax's build copies beside the package's own files, by where an app finds it, and where it is kept. */
const staged: Readonly<Record<string, string>> = {
  "packages/ui/analytics/README.md": "packages/parallax/README.md",
};

/** Each relative link in `file` to a file or a heading that is not there. */
function deadLinks(file: string): string[] {
  return [...read(file).matchAll(/\]\((?<target>[^)\s]+)\)/gu)]
    .map((match) => match.groups?.["target"] ?? "")
    .filter((target) => !/^[a-z]+:/u.test(target))
    .filter((target) => {
      const [to = "", anchor] = target.split("#");
      const destination = to === "" ? file : path.join(path.dirname(file), to);
      const linked = staged[destination] ?? destination;
      return (
        !existsSync(path.join(repo, linked)) ||
        (anchor !== undefined && !anchorsOf(linked).has(anchor))
      );
    })
    .map((target) => `${file}: dead link ${target}`);
}

test("the guides import only names @basis/ui exports", () => {
  expect(guides.flatMap(missingImports)).toStrictEqual([]);
});

test("the guides and the packages' messages name only tasks that exist", () => {
  expect([...guides, ...sources].flatMap(missingTasks)).toStrictEqual([]);
});

test("the messages that point at a section of the README name one it has", () => {
  const headings = new Set(
    [...read("packages/ui/README.md").matchAll(/^#+ (?<text>.+)$/gmu)].map(
      (match) => match.groups?.["text"],
    ),
  );
  const named = sources.flatMap((file) =>
    [...read(file).matchAll(/README(?: shows|,) under (?<section>[A-Z][^,.:`"]*)/gu)].map(
      (match) => match.groups?.["section"],
    ),
  );
  expect(named).not.toStrictEqual([]);
  expect(named.filter((section) => !headings.has(section))).toStrictEqual([]);
});

test("the guides' links resolve", () => {
  expect(guides.flatMap(deadLinks)).toStrictEqual([]);
});

test("the set-up installs the versions this repo is tested with", () => {
  const catalog = read("pnpm-workspace.yaml");
  const manifest = /```json\n(?<json>\{\n {2}"type"[\s\S]*?)```/u.exec(
    read("packages/ui/README.md"),
  );
  const versions = z.record(z.string(), z.string());
  const { dependencies, devDependencies } = z
    .object({ dependencies: versions, devDependencies: versions })
    .parse(JSON.parse(manifest?.groups?.["json"] ?? ""));
  const wrong = Object.entries({ ...dependencies, ...devDependencies })
    .filter(([name]) => name !== "@basis/ui")
    .filter(([name, version]) => {
      const pinned = new RegExp(`^ {2}"?${name}"?: (?<version>[\\d.]+)$`, "mu").exec(catalog);
      return pinned?.groups?.["version"] !== version.replace("^", "");
    });
  expect(wrong).toStrictEqual([]);
});
