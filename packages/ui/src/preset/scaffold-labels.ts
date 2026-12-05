/* What a scaffold calls a field and whether it holds a rate: a label from the schema's title as written, else from the
 * property's name with its identifiers and codes in capitals, and a rate by its display format, else by its name. */

import { wordsOf } from "./schema-example.ts";

/** The identifiers and codes a label writes in capitals, each as one word of a name: `cusip` is `CUSIP`. */
const capitals: ReadonlySet<string> = new Set([
  "api",
  "bp",
  "bps",
  "cs01",
  "cusip",
  "dv01",
  "figi",
  "fx",
  "id",
  "ids",
  "isin",
  "lei",
  "mtm",
  "nav",
  "oas",
  "pv01",
  "sedol",
  "sofr",
  "url",
  "uuid",
  "ytm",
  "ytw",
]);

/** A label made from a property's name, in sentence case but for the identifiers and codes written in capitals, as
 * `Security ID` for `security_id` and `CUSIP` for `cusip`. */
function nameLabel(name: string): string {
  return wordsOf(name)
    .split(" ")
    .map((word) => (capitals.has(word.toLowerCase()) ? word.toUpperCase() : word))
    .join(" ");
}

/** Whether a title is only its property's name in Title Case, as Pydantic writes `Security Id` for `security_id`: the
 * name's words, each with a capital and the rest small. `CUSIP` for `cusip` is written, not made. */
function madeTitle(name: string, title: string): boolean {
  return (
    wordsOf(title) === wordsOf(name) &&
    title.split(/\s+/u).every((word) => !/^\p{Lu}[\p{Lu}\d]+$/u.test(word))
  );
}

/** A field's label: its schema's title as written, as `P&L note` or `CUSIP`, unless it is only the name in Title Case,
 * as Pydantic writes `Security Id` for `security_id`, which reads as `Security ID`. */
function labelOf(name: string, title: unknown): string {
  return typeof title === "string" && !madeTitle(name, title) ? title : nameLabel(name);
}

/** The display formats a rate takes, a fraction shown as a percentage or in basis points. */
const rateFormats: ReadonlySet<string> = new Set(["bps", "pct"]);

/** A name that says a number is a rate, with no display format to say otherwise. */
const rateName = /^(?:coupon|rate|yield)$/iu;

/** Whether a number is a rate, a fraction typed in percent or basis points: by its display format, else by a name that
 * says so alone, since `fx_rate` is a price and `yield_curve_id` no rate. */
function isRate(name: string, formatKind: string | undefined): boolean {
  return formatKind === undefined ? rateName.test(name) : rateFormats.has(formatKind);
}

export { isRate, labelOf };
