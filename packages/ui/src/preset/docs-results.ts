/* What `vp run docs --search WORDS` prints, and the error for a name or a search the docs cannot answer, which names
 * the closest things they have. */

import { cut, width, wrap } from "./docs-entry.ts";
import type { Page } from "./docs-read.ts";
import { lineFound, propFound } from "./docs-quote.ts";
import { closest, search, searchable, suggestions } from "./docs-search.ts";
import type { Found, Searchable } from "./docs-search.ts";
import { TaskError } from "./task-error.ts";

/** The most results a search prints, besides the icons it names. */
const maxResults = 12;
/** The most icons a search names before it sends the agent to the list of them. */
const maxIcons = 24;
/** The widest a result's name is padded to; a longer one, a subsection's id, pushes its line out. */
const maxNameWidth = 32;
/** How many names the error for a name or a search the docs do not have suggests, and how many of them are icons or
 * pages. */
const suggested = { icons: 5, names: 3, pages: 1 };
/** The width of a result's kind, the longest being `component` and `operation`. */
const kindWidth = 9;

/** The pages, as the search sees them: by their heading, and by their text unless it is a whole README or a
 * changelog, which repeat what the sections hold. */
function pageSearchables(pages: readonly Page[]): Searchable[] {
  return pages.map(({ id, part, text, title }) => {
    const whole = part === "readme" || part === "changelog";
    const found = searchable(
      {
        kind: "page",
        lines: whole ? [] : text.split("\n"),
        module: id.split("/")[0] ?? "",
        name: id,
      },
      [title],
      whole ? "" : text,
    );
    return { ...found, nameWords: found.words, words: [] };
  });
}

/** A result's last column: what it is for, or the prop or the page's line that the words were found in, a page's
 * heading being in its id already. */
function aboutOf({ item }: Found, text: string): string {
  const prop =
    item.kind === "component" || item.kind === "type" ? propFound(item, text) : undefined;
  if (prop !== undefined && prop.description !== "") {
    return `${prop.name}: ${prop.description}`;
  }
  const line = item.kind === "page" ? lineFound(item, text) : undefined;
  return line ?? item.purpose;
}

/** The icons a search found, in a line or two, or how many when they are too many to name. */
function iconLines(icons: readonly Found[]): string[] {
  if (icons.length === 0) {
    return [];
  }
  if (icons.length > maxIcons) {
    return [
      "",
      `Icons: ${String(icons.length)} match; vp run docs icons lists every one by group.`,
    ];
  }
  return ["", ...wrap(`Icons: ${icons.map(({ item }) => item.name).join(", ")}.`)];
}

/** The error for a search that found nothing: the entries that hold the most of its words, or how to list them. */
function nothingFound(items: readonly Searchable[], text: string): TaskError {
  const near = closest(items, text, suggested.names).map(({ item }) => item.name);
  const offer =
    near.length === 0
      ? "search with fewer or other words, or run vp run docs to list the pages and components"
      : `the closest, holding some of them, are ${near.join(", ")}; print one with vp run docs NAME, search with fewer or other words, or run vp run docs to list the pages and components`;
  return new TaskError(
    `ERROR nothing in the installed catalogue or docs matches every word of "${text}": ${offer}.`,
  );
}

/** `vp run docs --search WORDS`. */
function searchFor(items: readonly Searchable[], text: string, json: boolean): string {
  const found = search(items, text);
  const icons = found.filter(({ item }) => item.kind === "icon");
  const entries = found.filter(({ item }) => item.kind !== "icon").slice(0, maxResults);
  if (found.length === 0) {
    throw nothingFound(items, text);
  }
  if (json) {
    const results = entries.map((one) => ({
      about: aboutOf(one, text),
      kind: one.item.kind,
      module: one.item.module,
      name: one.item.name,
      score: one.score,
    }));
    return JSON.stringify(
      { icons: icons.map(({ item }) => item.name), query: text, results },
      undefined,
      2,
    );
  }
  const nameWidth = Math.min(
    maxNameWidth,
    Math.max(0, ...entries.map(({ item }) => item.name.length)),
  );
  return [
    ...entries.map((one) =>
      cut(
        `  ${one.item.name.padEnd(nameWidth)}  ${one.item.kind.padEnd(kindWidth)}  ${aboutOf(one, text)}`,
        width,
      ),
    ),
    ...iconLines(icons),
    "",
    "Print one with vp run docs NAME.",
  ]
    .join("\n")
    .replace(/^\n/u, "");
}

/** The error for a name the docs do not have, with the closest names they do: an icon's for a name that ends in
 * `Icon`, else an entry's, a page's or an operation's, by its name or by what it holds. */
function unknownName(items: readonly Searchable[], name: string): TaskError {
  if (/icon$/iu.test(name)) {
    const icons = items.filter((item) => item.kind === "icon");
    const near = suggestions(
      icons.map((item) => item.name),
      name,
      suggested.icons,
    );
    return new TaskError(
      `ERROR @basis/ui has no icon named ${name}: the nearest are ${near.join(", ")}; vp run docs icons lists all ${String(icons.length)} by group, and vp run docs NAME prints one.`,
    );
  }
  const others = items.filter((item) => item.kind !== "icon");
  const pages = others.filter((item) => item.kind === "page");
  const close = [
    ...new Set([
      ...suggestions(
        others.map((item) => item.name),
        name,
        suggested.names,
      ),
      ...closest(pages, name, suggested.pages).map(({ item }) => item.name),
    ]),
  ];
  const offer =
    close.length === 0
      ? "run vp run docs --search WORDS to find one by what it does, or vp run docs to list the pages and components"
      : `did you mean ${close.join(", ")}? Run vp run docs NAME with one, or vp run docs --search WORDS to find one by what it does`;
  return new TaskError(`ERROR there is no ${name} in the installed catalogue or docs: ${offer}.`);
}

export { pageSearchables, searchFor, unknownName };
