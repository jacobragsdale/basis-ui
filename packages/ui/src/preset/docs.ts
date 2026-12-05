/* The docs of the installed version, which an agent reads rather than a page on the web that may describe another:
 *
 *   vp run docs                  the pages, the modules, and each family's main component
 *   vp run docs NAME             one component, hook, function, type or module from the installed catalogue,
 *                                @basis/ui/catalogue.json, such as `Select`, `numberText`, `DataTableColumn` or `dates`;
 *                                an icon, such as `ArrowUpDownIcon`; a page: a README whole, as `ui` or `parallax`, one of
 *                                its sections, as `ui/SLUG`, SLUG alone or its heading, a subsection, as
 *                                `ui/SLUG/SUBSLUG` or its heading, or the changelog, as `ui/changelog`; or an operation
 *                                of the app's API, as `api/ID` or ID alone
 *   vp run docs icons            every icon, by group (docs-icons.ts)
 *   vp run docs api              the operations in the app's openapi.json (docs-api.ts)
 *   vp run docs --search WORDS   whatever holds every word, in its name, purpose, props or text, best first
 *
 * `--json` prints any of them as JSON. */

import {
  apiDocument,
  apiJson,
  apiListing,
  apiSearchables,
  operationJson,
  operationText,
} from "./docs-api.ts";
import { entryJson, entryText } from "./docs-entry.ts";
import { functionLines } from "./docs-members.ts";
import { cut, width, wrap } from "./docs-text.ts";
import { iconJson, iconNamed, iconsJson, iconsText, iconText } from "./docs-icons.ts";
import { docsOf, slugOf } from "./docs-read.ts";
import type { Docs, Page } from "./docs-read.ts";
import { pageSearchables, searchFor, unknownName } from "./docs-results.ts";
import { catalogueSearchables, entryNamed, iconSearchables } from "./docs-catalogue.ts";
import { searchable } from "./docs-search.ts";
import type { Searchable } from "./docs-search.ts";
import { readArgs } from "./task-args.ts";
import type { TaskSpec } from "./task-args.ts";
import { TaskError } from "./task-error.ts";

/** Each family's main component, the one its example is on, with what it is for. */
function familyLines({ catalogue }: Docs): string[] {
  const mains = catalogue.components.filter((component) => component.example !== undefined);
  const nameWidth = Math.max(...mains.map((component) => component.name.length));
  return mains.map((component) =>
    cut(`  ${component.name.padEnd(nameWidth)}  ${component.purpose}`, width),
  );
}

/** The module whose helpers an app's tests are written with, which the listing names one a line. */
const testingModule = "@basis/ui/testing";

/** The list `vp run docs` prints: each README's sections, the modules, each family's main component, and the
 * helpers an app's tests are written with. */
function listing(known: Docs): string {
  const sections = known.pages.filter((page) => page.part !== "subsection");
  const idWidth = Math.max(...sections.map((page) => page.id.length));
  const pageLines = known.readmes.flatMap((readme) => [
    "",
    `${readme.label}:`,
    ...sections
      .filter((page) => page.id === readme.short || page.id.startsWith(`${readme.short}/`))
      .map((page) => `  ${page.id.padEnd(idWidth)}  ${page.title}`),
  ]);
  return [
    ...pageLines.slice(1),
    "",
    ...wrap(`Modules: ${known.catalogue.modules.map((module) => module.name).join(", ")}.`),
    "",
    "Components, each family's main one:",
    ...familyLines(known),
    "",
    `Test helpers, from ${testingModule}:`,
    ...functionLines(known.catalogue.functions.filter((fn) => fn.module === testingModule)),
    "",
    ...wrap(
      "Print one with vp run docs NAME: a component, hook, function, type, module, icon or page, such as vp run docs Select, vp run docs numberText or vp run docs ui/calling-the-api. vp run docs icons lists the icons, and vp run docs api the operations of the app's openapi.json. Find one by what it does with vp run docs --search WORDS, such as vp run docs --search date range. Add --json for JSON.",
    ),
  ].join("\n");
}

function listingJson({ catalogue, pages }: Docs): string {
  const families = Map.groupBy(
    catalogue.components,
    (component) => `${component.module} ${component.family}`,
  );
  return JSON.stringify(
    {
      families: [...families.values()].map((members) => ({
        members: members.map((member) => member.name),
        module: members[0]?.module,
        name: members[0]?.family,
      })),
      modules: catalogue.modules,
      pages: pages.map(({ id, title }) => ({ id, title })),
    },
    undefined,
    2,
  );
}

/** An entry from a package the app has not installed says so first. */
function notInstalled(known: Docs, module: string): string {
  const pkg = module.startsWith("@basis/parallax") ? "@basis/parallax" : "@basis/ui";
  return known.installed.has(pkg)
    ? ""
    : `${pkg} is not installed in this app: add it with vp add ${pkg} to use this.\n\n`;
}

/** The page `name` names: by its id's last part, as `calling-the-api`, or by its heading, as `Writing a fixture`, when
 * only one page has it. */
function pageNamed(pages: readonly Page[], name: string): Page | undefined {
  for (const slug of [name, slugOf(name)]) {
    const bySlug = pages.filter((page) => page.id.endsWith(`/${slug}`));
    if (bySlug.length === 1) {
      return bySlug[0];
    }
  }
  return undefined;
}

/** `vp run docs icons`, `api` or `api/ID`, or `undefined` for any other name. */
async function listNamed(known: Docs, name: string, json: boolean): Promise<string | undefined> {
  if (name === "icons") {
    return json ? iconsJson(known.catalogue) : iconsText(known.catalogue);
  }
  if (name === "api") {
    return json ? apiJson(known.root) : apiListing(known.root);
  }
  if (name.startsWith("api/")) {
    const id = name.slice("api/".length);
    return json ? operationJson(known.root, id) : operationText(known.root, id);
  }
  return undefined;
}

/** The catalogue's entry or icon `name` names, printed, or `undefined` when it names neither. */
function catalogueNamed(known: Docs, name: string, json: boolean): string | undefined {
  const entry = entryNamed(known.catalogue, name);
  if (entry !== undefined) {
    const module = entry.kind === "module" ? entry.entry.name : entry.entry.module;
    return json
      ? entryJson(known.catalogue, entry)
      : `${notInstalled(known, module)}${entryText(known.catalogue, entry)}`;
  }
  const icon = iconNamed(known.catalogue, name);
  if (icon !== undefined) {
    return json ? iconJson(icon) : iconText(known.catalogue, icon);
  }
  return undefined;
}

/** Everything a search reads: the catalogue's entries, the pages, the icons, and the API's operations. */
function searchables(known: Docs): Searchable[] {
  return [
    ...catalogueSearchables(known.catalogue),
    ...pageSearchables(known.pages),
    searchable({ kind: "page", module: "ui", name: "icons" }, [
      "Every icon @basis/ui exports, by group, with its older names",
    ]),
    ...apiSearchables(known.root),
    ...iconSearchables(known.catalogue),
  ];
}

/** The page or the API's operation `name` names, printed, or `undefined` when it names neither. */
async function pageOrOperation(
  known: Docs,
  name: string,
  json: boolean,
): Promise<string | undefined> {
  const page = pageNamed(known.pages, name);
  if (page !== undefined) {
    return json ? JSON.stringify({ kind: "page", ...page }, undefined, 2) : page.text;
  }
  const api = apiDocument(known.root);
  if (api?.operations.has(name) !== true) {
    return undefined;
  }
  return json ? operationJson(known.root, name) : operationText(known.root, name);
}

/** `vp run docs NAME`: a page by its id first, then a list, an entry or an icon, then a page by its slug or heading,
 * then an operation. */
async function lookUp(known: Docs, name: string, json: boolean): Promise<string> {
  const exactPage = known.pages.find((page) => page.id === name);
  if (exactPage !== undefined) {
    return json ? JSON.stringify({ kind: "page", ...exactPage }, undefined, 2) : exactPage.text;
  }
  const found =
    (await listNamed(known, name, json)) ??
    catalogueNamed(known, name, json) ??
    (await pageOrOperation(known, name, json));
  if (found === undefined) {
    throw unknownName(searchables(known), name);
  }
  return found;
}

const usage =
  "run vp run docs, vp run docs NAME or vp run docs --search WORDS, each with --json if wanted";

const spec: TaskSpec = {
  flags: {
    json: {},
    search: {
      missing: `ERROR vp run docs --search needs the words to find: ${usage}.`,
      value: true,
    },
  },
  task: "vp run docs",
  usage,
};

/** What the arguments ask for: the listing, a name, or a search, and whether as JSON. A search's words are its value
 * and the words after it, as `--search net settlement`. */
function parse(args: readonly string[]): { json: boolean; name?: string; search?: string } {
  const read = readArgs(args, spec);
  const json = read.has("json");
  const [first, ...more] = read.positionals;
  const [words] = read.values("search");
  if (words !== undefined) {
    return { json, search: [words, ...read.positionals].join(" ").trim() };
  }
  if (more.length > 0) {
    throw new TaskError(`ERROR vp run docs takes one name at most: ${usage}.`);
  }
  return first === undefined ? { json } : { json, name: first };
}

/** `vp run docs [NAME | --search WORDS] [--json]`. */
async function docs(root: string, args: readonly string[]): Promise<string> {
  const asked = parse(args);
  const found = await docsOf(root);
  if (asked.search !== undefined) {
    return searchFor(searchables(found), asked.search, asked.json);
  }
  if (asked.name !== undefined) {
    return lookUp(found, asked.name, asked.json);
  }
  return asked.json ? listingJson(found) : listing(found);
}

export { docs };
