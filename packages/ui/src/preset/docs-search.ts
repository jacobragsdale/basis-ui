/* How `vp run docs` finds an entry: by its name, exactly or ignoring case, for `vp run docs NAME`; by the words of what
 * it is, for `vp run docs --search WORDS`; and the names closest to one it does not have, for the error that suggests
 * them. A search reads an entry's name, what it is for, its own props' names and descriptions, a README section's
 * heading and its text, an icon's names and an operation of the app's API, and ranks a match in a name first, then in
 * a prop's name, then in what the entry is for, then anywhere in its text. */

import type { Entry } from "./docs-entry.ts";

/** A prop or field, as a search sees it. */
interface SearchProp {
  readonly name: string;
  readonly description: string;
}

/** Anything `vp run docs NAME` prints, as the search sees it. */
interface Searchable {
  readonly name: string;
  readonly kind: Entry["kind"] | "page" | "icon" | "operation";
  readonly module: string;
  readonly purpose: string;
  /** Its name's words, as `DateRangePicker` holds `date`, `range` and `picker`; an icon's aliases' too. */
  readonly nameWords: readonly string[];
  /** The words of what it is for, when to use it, its family and its module. */
  readonly words: readonly string[];
  /** Its own props or fields. */
  readonly props: readonly SearchProp[];
  /** The words of its props' descriptions, or a page's text. */
  readonly details: readonly string[];
  /** A page's lines, which the result quotes the best of. */
  readonly lines: readonly string[];
}

/** The longest word that is matched only whole, and keeps a final `s`. */
const shortWord = 3;

/** Words a search ignores. */
const ignored = new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "by",
  "for",
  "from",
  "in",
  "is",
  "it",
  "of",
  "on",
  "or",
  "the",
  "to",
  "with",
]);

/** The words of `text`, in lower case, each without a plural's `s`. */
function wordsOf(text: string): string[] {
  return text
    .replaceAll(/(?<lower>[a-z0-9])(?<upper>[A-Z])/gu, "$<lower> $<upper>")
    .replaceAll(/(?<upper>[A-Z])(?<word>[A-Z][a-z])/gu, "$<upper> $<word>")
    .toLowerCase()
    .split(/[^a-z0-9]+/u)
    .filter((word) => word !== "" && !ignored.has(word))
    .map((word) =>
      word.length > shortWord && word.endsWith("s") && !word.endsWith("ss")
        ? word.slice(0, -1)
        : word,
    );
}

/** An item the search reads: its name, kind and module, then its texts, the first of which is what it is for. */
function searchable(
  item: Pick<Searchable, "kind" | "module" | "name"> & Partial<Pick<Searchable, "lines" | "props">>,
  texts: readonly (string | undefined)[],
  details = "",
): Searchable {
  const props = item.props ?? [];
  return {
    ...item,
    details: wordsOf(`${details} ${props.map((prop) => prop.description).join(" ")}`),
    lines: item.lines ?? [],
    nameWords: wordsOf(item.name),
    props,
    purpose: texts[0] ?? "",
    words: texts.flatMap((part) => wordsOf(part ?? "")),
  };
}

/** What a match of a query word is worth, by where it is: in the name, a page's heading, a prop's name, what the
 * entry is for, or its other text, as a prop's description or a page's lines. */
const points = { detail: 1, heading: 6, name: 10, prop: 8, text: 3 };
/** How close a query word is to a word: whole, or one starting the other, both four letters or more. */
const whole = 4;
const part = 1;

function closeness(query: string, word: string): number {
  if (query === word) {
    return whole;
  }
  return Math.min(query.length, word.length) > shortWord &&
    (word.startsWith(query) || query.startsWith(word))
    ? part
    : 0;
}

/** The closeness of `query` to the closest of `words`, and how many of them it matches. */
function bestIn(query: string, words: readonly string[]): { best: number; count: number } {
  let best = 0;
  let count = 0;
  for (const word of words) {
    const close = closeness(query, word);
    best = Math.max(best, close);
    count += close > 0 ? 1 : 0;
  }
  return { best, count };
}

/** Points for a match `value` is worth, a quarter for a part of a word, half again for a second match in a short text. */
function worth(
  { best, count }: { best: number; count: number },
  value: number,
  again: boolean,
): number {
  return (value * best) / whole + (again && count > 1 ? value / 2 : 0);
}

/** One query word's points in an item, 0 when it matches nothing it holds. A page's heading counts for less than an
 * entry's name, and a page's text, which is long, for one match at most. */
function wordPoints(item: Searchable, query: string): number {
  const page = item.kind === "page";
  return (
    worth(bestIn(query, item.nameWords), page ? points.heading : points.name, false) +
    worth(
      bestIn(
        query,
        item.props.flatMap((one) => wordsOf(one.name)),
      ),
      points.prop,
      false,
    ) +
    worth(bestIn(query, item.words), points.text, false) +
    worth(bestIn(query, item.details), points.detail, !page)
  );
}

interface Found {
  readonly item: Searchable;
  readonly score: number;
  /** How many of the query's words it holds. */
  readonly matched: number;
  /** How often its text holds them, which ranks one page above another that mentions them less. */
  readonly mentions: number;
}

/** What a type gives up to what an app builds with: a component whose prop the query names ranks above the type that
 * describes the same prop, and a type with no purpose of its own lower still. */
const typeBeside = points.prop / 2;
const typeAlone = typeBeside + 1;

/** An item's score for the query's words, how many it holds, and how often. */
function scoreOf(item: Searchable, query: readonly string[]): Found {
  const each = query.map((word) => wordPoints(item, word));
  const score = each.reduce((sum, one) => sum + one, 0);
  const matched = each.filter((one) => one > 0).length;
  const mentions = query.reduce((sum, word) => sum + bestIn(word, item.details).count, 0);
  return {
    item,
    matched,
    mentions,
    score: item.kind === "type" ? score - (item.purpose === "" ? typeAlone : typeBeside) : score,
  };
}

/** What ranks a kind first when scores tie: what an app builds with before what describes it. */
const kindOrder: readonly Searchable["kind"][] = [
  "component",
  "function",
  "operation",
  "page",
  "icon",
  "module",
  "type",
];

function ranked(one: Found, other: Found): number {
  return (
    other.matched - one.matched ||
    other.score - one.score ||
    other.mentions - one.mentions ||
    kindOrder.indexOf(one.item.kind) - kindOrder.indexOf(other.item.kind) ||
    one.item.name.length - other.item.name.length ||
    one.item.name.localeCompare(other.item.name)
  );
}

/** The items that hold every word of `text`, best first. */
function search(items: readonly Searchable[], text: string): Found[] {
  const query = wordsOf(text);
  return query.length === 0
    ? []
    : items
        .map((item) => scoreOf(item, query))
        .filter(({ matched }) => matched === query.length)
        .toSorted(ranked);
}

/** The items that hold the most of the words of `text`, when none holds them all, best first. */
function closest(items: readonly Searchable[], text: string, count: number): Found[] {
  const query = wordsOf(text);
  return items
    .map((item) => scoreOf(item, query))
    .filter(({ matched }) => matched > 0)
    .toSorted(ranked)
    .slice(0, count);
}

/** The number of single-character edits from `one` to `other`. */
function distance(one: string, other: string): number {
  let previous = Array.from({ length: other.length + 1 }, (_unused, index) => index);
  for (let row = 0; row < one.length; row += 1) {
    const current = [row + 1];
    for (let column = 0; column < other.length; column += 1) {
      const changed = one[row] === other[column] ? 0 : 1;
      current.push(
        Math.min(
          (previous[column + 1] ?? 0) + 1,
          (current[column] ?? 0) + 1,
          (previous[column] ?? 0) + changed,
        ),
      );
    }
    previous = current;
  }
  return previous.at(-1) ?? 0;
}

/** A name may be this many characters per edit from one the docs have and still be suggested. */
const editsPerName = 3;

/** The names closest to `name`: holding it, or sharing the most of its words, or within a few edits of it, nearest
 * first. */
function suggestions(names: readonly string[], name: string, count: number): string[] {
  const wanted = name.toLowerCase();
  const words = wordsOf(name);
  const near = Math.max(2, Math.floor(wanted.length / editsPerName));
  return [...new Set(names)]
    .map((candidate) => {
      const lower = candidate.toLowerCase();
      const shared = words.filter((word) => wordsOf(candidate).includes(word)).length;
      const holds = lower.includes(wanted) || wanted.includes(lower);
      return { candidate, edits: distance(wanted, lower), holds, shared };
    })
    .filter(({ edits, holds, shared }) => holds || edits <= near || shared > 1)
    .toSorted(
      (one, other) =>
        Number(other.holds) - Number(one.holds) ||
        other.shared - one.shared ||
        one.edits - other.edits ||
        one.candidate.length - other.candidate.length,
    )
    .slice(0, count)
    .map(({ candidate }) => candidate);
}

export { bestIn, closest, distance, search, searchable, suggestions, wordsOf };
export type { Found, Searchable, SearchProp };
