/* What `vp run docs` reads, from the app's installed packages: each one's README, as pages, the whole and each of its
 * sections, its changelog, and `@basis/ui`'s catalogue. */

import path from "node:path";

import { catalogueSchema } from "#catalogue/format.ts";
import type { Catalogue } from "#catalogue/format.ts";

import { readOptional } from "./files.ts";
import { installedManifest, versionAt } from "./installed.ts";
import { TaskError } from "./task-error.ts";

/** The packages whose README is the docs, by the short name a page starts with. */
const documented = [
  { name: "@basis/ui", short: "ui" },
  { name: "@basis/ui", short: "parallax" },
];

const fence = "```";
const sectionHeading = /^## (?<title>.+)$/u;
const subsectionHeading = /^### (?<title>.+)$/u;

/** A page: a README whole, one of its `## ` sections or `### ` subsections, or a changelog. */
interface Page {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly part: "readme" | "section" | "subsection" | "changelog";
}

/** An installed package's README and changelog, with its version and where it is. */
interface Readme {
  readonly short: string;
  readonly label: string;
  readonly text: string;
  readonly changelog: string | undefined;
}

/** A section's heading as the last part of its page's id: `Calling the API` as `calling-the-api`. */
function slugOf(title: string): string {
  return title
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, "-")
    .replaceAll(/^-|-$/gu, "");
}

/** The README of the package `name`, installed for the app at `root`, or `undefined` when it is not installed. */
async function readmeOf(root: string, name: string, short: string): Promise<Readme | undefined> {
  const manifest = installedManifest(root, name);
  const folder = short === "parallax" ? "analytics/" : "";
  const text =
    manifest === undefined
      ? undefined
      : await readOptional(path.join(path.dirname(manifest), folder, "README.md"));
  if (manifest === undefined || text === undefined) {
    return undefined;
  }
  const version = versionAt(manifest) ?? "unknown";
  return {
    changelog:
      folder === ""
        ? await readOptional(path.join(path.dirname(manifest), "CHANGELOG.md"))
        : undefined,
    label: `${name} ${version}, node_modules/${name}/${folder}README.md`,
    short,
    text,
  };
}

/** Each heading `heading` matches, one inside a code block left alone, with its lines, up to the next line `ends`
 * matches. */
function headedParts(
  lines: readonly string[],
  heading: RegExp,
  ends: RegExp,
): { title: string; lines: string[] }[] {
  const parts: { title: string | undefined; lines: string[] }[] = [];
  let inCode = false;
  for (const line of lines) {
    inCode = line.trimStart().startsWith(fence) ? !inCode : inCode;
    const title = inCode ? undefined : heading.exec(line)?.groups?.["title"];
    if (title !== undefined || (!inCode && ends.test(line))) {
      parts.push({ lines: [], title });
    }
    parts.at(-1)?.lines.push(line);
  }
  return parts.flatMap(({ lines: held, title }) =>
    title === undefined ? [] : [{ lines: held, title }],
  );
}

/** Each `## ` section of a README as a page, and each `### ` subsection in it as a page of its own, as
 * `ui/running-the-app-in-fixture-mode/writing-a-fixture`. */
function sectionsOf(readme: Readme): readonly Page[] {
  const pages: Page[] = [];
  for (const { lines, title } of headedParts(
    readme.text.split("\n"),
    sectionHeading,
    sectionHeading,
  )) {
    const id = `${readme.short}/${slugOf(title)}`;
    pages.push({ id, part: "section", text: lines.join("\n").trimEnd(), title });
    for (const sub of headedParts(lines, subsectionHeading, /^#{2,3} /u)) {
      const text = sub.lines.join("\n").trimEnd();
      pages.push({ id: `${id}/${slugOf(sub.title)}`, part: "subsection", text, title: sub.title });
    }
  }
  return pages;
}

function pagesOfReadme(readme: Readme): Page[] {
  const changelog =
    readme.changelog === undefined
      ? []
      : [
          {
            id: `${readme.short}/changelog`,
            part: "changelog" as const,
            text: readme.changelog.trimEnd(),
            title: "What changed, version by version",
          },
        ];
  return [
    {
      id: readme.short,
      part: "readme" as const,
      text: readme.text.trimEnd(),
      title: "The whole README",
    },
    ...sectionsOf(readme),
    ...changelog,
  ];
}

/** The installed catalogue, which `@basis/ui` ships beside its README. */
async function catalogueOf(root: string): Promise<Catalogue> {
  const manifest = installedManifest(root, "@basis/ui") ?? "";
  const file = path.join(path.dirname(manifest), "catalogue.json");
  const parsed = catalogueSchema.safeParse(JSON.parse((await readOptional(file)) ?? "null"));
  if (!parsed.success) {
    throw new TaskError(
      `ERROR the installed @basis/ui has no catalogue this task can read at ${file}: run vp install, then vp run upgrade if it repeats.`,
    );
  }
  return parsed.data;
}

/** What the docs read: the installed READMEs, their pages, and the catalogue. */
interface Docs {
  /** The app's root, where its own API document is. */
  readonly root: string;
  readonly readmes: readonly Readme[];
  readonly pages: readonly Page[];
  readonly catalogue: Catalogue;
  readonly installed: ReadonlySet<string>;
}

async function docsOf(root: string): Promise<Docs> {
  const found = await Promise.all(
    documented.map(async ({ name, short }) => readmeOf(root, name, short)),
  );
  const readmes = found.filter((readme) => readme !== undefined);
  if (readmes.length === 0) {
    throw new TaskError(
      "ERROR @basis/ui is not installed, and its README is the docs: run vp install.",
    );
  }
  const installed = new Set(
    documented.flatMap(({ name }) => (installedManifest(root, name) === undefined ? [] : [name])),
  );
  return {
    catalogue: await catalogueOf(root),
    installed,
    pages: readmes.flatMap((readme) => pagesOfReadme(readme)),
    readmes,
    root,
  };
}

export { docsOf, slugOf };
export type { Docs, Page, Readme };
