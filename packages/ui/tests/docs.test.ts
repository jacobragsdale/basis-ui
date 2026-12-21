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

/** The tasks `vp run NAME` finds in an app on the preset. */
const appTasks = new Set(Object.keys(basisPreset().run?.tasks ?? {}));

const manifestScripts = z.object({ scripts: z.record(z.string(), z.string()).optional() });

/** Whether `vp run @basis/NAME#TASK` runs something: a script of that package, or a task its vite.config.ts defines. */
function isPackageTask(task: string): boolean {
  const [name = "", own = ""] = task.replace("@basis/", "").split("#");
  const { scripts } = manifestScripts.parse(JSON.parse(read(`packages/${name}/package.json`)));
  return (
    scripts?.[own] !== undefined ||
    new RegExp(`^ {6}"?${own}"?: \\{`, "mu").test(read(`packages/${name}/vite.config.ts`))
  );
}

/** Each `vp run` command `file` names that runs nothing. */
function missingTasks(file: string): string[] {
  return [...read(file).matchAll(/vp run (?<task>[@\w][@\w/#-]*)/gu)]
    .map((match) => match.groups?.["task"] ?? "")
    .filter((task) => !(task.includes("#") ? isPackageTask(task) : appTasks.has(task)))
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

test("each vp add in the README and the changelog names the version this repo has", () => {
  const catalog = read("pnpm-workspace.yaml");
  const guide = read("packages/ui/README.md") + read("packages/ui/CHANGELOG.md");
  const added = [...guide.matchAll(/vp add (?<name>[\w/-]+)@(?<version>[\d.]*\d)/gu)];
  expect(added).not.toHaveLength(0);
  for (const { groups } of added) {
    expect(catalog).toMatch(
      new RegExp(`^ {2}"?${groups?.["name"] ?? ""}"?: ${groups?.["version"] ?? ""}$`, "mu"),
    );
  }
});

/** Every name some module of the two packages exports. */
const exportedNames: ReadonlySet<string> = new Set(sources.flatMap((file) => [...exportsOf(file)]));

/** The names a comment's `@see` lines list, up to its next tag or blank line. */
function namesSeen(file: string): string[] {
  return [...read(file).matchAll(/^ \* @see (?<list>.*(?:\n \* (?!@)\S.*)*)/gmu)].flatMap((match) =>
    (match.groups?.["list"] ?? "")
      .replaceAll("*/", "")
      .replaceAll(/\n \* /gu, " ")
      .split(",")
      .map((name) => name.trim().replace(/\.$/u, ""))
      .filter((name) => /^\w+$/u.test(name)),
  );
}

test("a comment's @see names what the packages export", () => {
  const seen = sources.flatMap((file) => namesSeen(file).map((name) => ({ file, name })));
  expect(seen.length).toBeGreaterThan(100);
  expect(seen.filter(({ name }) => !exportedNames.has(name))).toStrictEqual([]);
});

test("the README's prose names components that exist", () => {
  const others = new Set(["Caddyfile", "Dockerfile", "Intl", "Math"]);
  const prose = read("packages/ui/README.md").replaceAll(/```[\s\S]*?```/gu, "");
  const named = [...prose.matchAll(/`<?(?<name>[A-Z][a-z]\w*)/gu)].map(
    (match) => match.groups?.["name"] ?? "",
  );
  const elements = guides.flatMap((file) =>
    [...read(file).matchAll(/`<(?<name>[A-Z]\w+)>?`/gu)].map(
      (match) => match.groups?.["name"] ?? "",
    ),
  );
  expect(
    [...named, ...elements].filter((name) => !exportedNames.has(name) && !others.has(name)),
  ).toStrictEqual([]);
});

test("nothing but the changelog names what 0.2.0 removed", () => {
  const table = /### Removed\n(?<rows>[\s\S]*?)###/u.exec(read("packages/ui/CHANGELOG.md"));
  const everySource = sources.map(read).join("\n");
  // One-word names, such as Item, are also words, and an internal function may keep a removed one's name.
  const cells = [...(table?.groups?.["rows"] ?? "").matchAll(/^\| (?<cell>[^|]*)\|/gmu)]
    .map((row) => row.groups?.["cell"] ?? "")
    .join(" ");
  const removed = [...cells.matchAll(/`(?<name>\w+)`/gu)]
    .map((match) => match.groups?.["name"] ?? "")
    .filter((name) => /[a-z\d][A-Z]/u.test(name))
    .filter(
      (name) =>
        !new RegExp(`(?:function|const|type|interface|public) ${name}\\b`, "u").test(everySource),
    );
  expect(removed).toContain("DataTable");
  // A method of the same name on another library's object, such as Monaco's defineTheme, is that library's.
  const mention = new RegExp(`(?<!\\.)\\b(?:${removed.join("|")})\\b`, "gu");
  const files = [...guides, ...sources].filter((file) => file !== "docs/decisions.md");
  expect(
    files.flatMap((file) => [...read(file).matchAll(mention)].map(([name]) => `${file}: ${name}`)),
  ).toStrictEqual([]);
});

test("the packages a source, a test or a guide names are there", () => {
  const tests = globSync(
    "packages/{ui,parallax,showcase,consumer}/{src,tests}/**/*.test.{ts,tsx}",
    {
      cwd: repo,
    },
  );
  const named = [...guides, ...sources, ...tests].flatMap((file) =>
    Array.from(read(file).matchAll(/(?<![\w/.@-])packages\/[a-z]+\b/gu), ([folder]) => ({
      file,
      folder,
    })),
  );
  expect(named.length).toBeGreaterThan(10);
  expect(named.filter(({ folder }) => !existsSync(path.join(repo, folder)))).toStrictEqual([]);
});

test("the documents a source or a guide names are there", () => {
  const missing = [...guides, ...sources].flatMap((file) => {
    const owner = file.split("/").slice(0, 2).join("/");
    // basis's contract is a document of another repo, and docs/README.md is an example of a path.
    const documents = read(file).matchAll(
      /(?<![\w/.-])docs\/(?!(?:contract|README)\.md)[\w/-]+\.md/gu,
    );
    return Array.from(documents, ([document]) => document)
      .filter(
        (document) =>
          !existsSync(path.join(repo, document)) && !existsSync(path.join(repo, owner, document)),
      )
      .map((document) => `${file}: ${document}`);
  });
  expect(missing).toStrictEqual([]);
});
