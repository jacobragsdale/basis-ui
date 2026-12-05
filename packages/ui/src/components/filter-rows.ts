/* Which rows a page's active filters keep: each filter reads its field from a row through the page's accessor, and a
 * row stays when every active filter takes its field. Text matches the text a field shows, ignoring case; a choice, the
 * option's value; a date range, a `Temporal.PlainDate` or ISO 8601 text between its ends, an instant by its date in
 * New York, as `DateTime` shows it; a number range, a number between its ends. A field with no value, `null` or
 * `undefined`, passes no active filter. */

import { shownDate } from "./date-time-text.ts";
import { chosenOf, isDateRangeValue, isNumberRangeValue } from "./filter-definitions.ts";
import type {
  DateRangeFilterValue,
  FilterDefinition,
  FilterDefinitions,
  FilterValues,
  NumberRangeFilterValue,
} from "./filter-definitions.ts";

/** What a field of a row gives a filter: its text, its option's value or values, a date, or a number. */
type FilterCell = string | number | Temporal.PlainDate | readonly string[] | null | undefined;

/** What a field of a row gives a filter of its kind, `null` or `undefined` where it holds none: a number range's
 * field a number, never its text; a date range's a `Temporal.PlainDate` or ISO 8601 text, a date's or an instant's;
 * and a text, choice or several choices' field its text, or a list of texts. */
type FilterCellOf<TDefinition extends FilterDefinition> = TDefinition extends {
  readonly kind: "numberRange";
}
  ? number | null | undefined
  : TDefinition extends { readonly kind: "dateRange" }
    ? Temporal.PlainDate | string | null | undefined
    : string | readonly string[] | null | undefined;

/** How each filter reads its field from a row, by the filter's name, giving what its kind compares. */
type FilterFields<TRow, TFilters extends FilterDefinitions> = {
  readonly [TName in keyof TFilters]: (row: TRow) => FilterCellOf<TFilters[TName]>;
};

/** A cell's texts: the text, each of a list, or none. */
function textsOf(cell: FilterCell): readonly string[] {
  if (typeof cell === "string") {
    return [cell];
  }
  if (Array.isArray(cell)) {
    return cell.filter((item): item is string => typeof item === "string");
  }
  return [];
}

/** A cell's date as ISO 8601 text, which orders as the dates do: the date `DateTime` shows for it, so an instant's is
 * its date in New York, not the UTC date its text begins with. */
function dateOf(cell: FilterCell): string | undefined {
  if (cell instanceof Temporal.PlainDate) {
    return cell.toString();
  }
  return typeof cell === "string" ? shownDate(cell)?.toString() : undefined;
}

function inDateRange(cell: FilterCell, { start, end }: DateRangeFilterValue): boolean {
  const day = dateOf(cell);
  return day !== undefined && start <= day && day <= end;
}

function inNumberRange(cell: FilterCell, { min, max }: NumberRangeFilterValue): boolean {
  return (
    typeof cell === "number" &&
    !Number.isNaN(cell) &&
    (min === undefined || cell >= min) &&
    (max === undefined || cell <= max)
  );
}

/** A test that passes nothing, for a value not of its filter's kind. */
function passesNothing(): boolean {
  return false;
}

/** The test of a text filter: text a field holds, ignoring case, lowered once rather than for each row. */
function textTest(value: unknown): (cell: FilterCell) => boolean {
  if (typeof value !== "string") {
    return passesNothing;
  }
  const wanted = value.toLowerCase();
  return (cell) => textsOf(cell).some((text) => text.toLowerCase().includes(wanted));
}

/** The test of a filter of several choices: any of a field's texts among those chosen, looked up in a set. */
function multiChoiceTest(value: unknown): (cell: FilterCell) => boolean {
  const chosen = new Set(chosenOf(value));
  return (cell) => textsOf(cell).some((text) => chosen.has(text));
}

/** The test one active filter's value makes of a field's cell, made once for every row: a value not of the filter's
 * kind passes nothing. */
function filterTest(definition: FilterDefinition, value: unknown): (cell: FilterCell) => boolean {
  switch (definition.kind) {
    case "text": {
      return textTest(value);
    }
    case "choice": {
      return typeof value === "string" ? (cell) => textsOf(cell).includes(value) : passesNothing;
    }
    case "multiChoice": {
      return multiChoiceTest(value);
    }
    case "dateRange": {
      return isDateRangeValue(value) ? (cell) => inDateRange(cell, value) : passesNothing;
    }
    case "numberRange": {
      return isNumberRangeValue(value) ? (cell) => inNumberRange(cell, value) : passesNothing;
    }
    default: {
      return passesNothing;
    }
  }
}

/** Whether a field's cell passes one active filter's value; a value not of the filter's kind passes nothing. */
function matchesFilter(definition: FilterDefinition, value: unknown, cell: FilterCell): boolean {
  return filterTest(definition, value)(cell);
}

interface FilterRowsOptions<TRow, TFilters extends FilterDefinitions> {
  /** The page's filters, as `defineFilters` returned them. */
  readonly filters: TFilters;
  /** The active filters, as `useFilters` gives them in `values`. */
  readonly values: FilterValues<TFilters>;
  /** How each filter reads its field from a row. */
  readonly fields: FilterFields<TRow, TFilters>;
}

/** The rows every active filter keeps, in their order. A row's field passes text that it holds, ignoring case; the
 * option chosen, or any of those chosen; or a date or number inside the range. With no filter active it returns
 * `rows` itself.
 *
 * @use For a page's own filtering of rows it holds, such as a Table's or a DataTable's data under a FilterBar. Rows an
 * API filters are filtered there: send it the values instead.
 * @see FilterBar, useFilters, defineFilters, DataTable */
function filterRows<TRow, TFilters extends FilterDefinitions>(
  rows: readonly TRow[],
  { filters, values, fields }: FilterRowsOptions<TRow, TFilters>,
): readonly TRow[] {
  const held: Readonly<Record<string, unknown>> = values;
  const active = Object.entries(held).flatMap(([name, value]) => {
    const definition = filters[name];
    const field = fields[name];
    return definition === undefined || field === undefined || value === undefined
      ? []
      : [{ field, passes: filterTest(definition, value) }];
  });
  if (active.length === 0) {
    return rows;
  }
  return rows.filter((row) => active.every(({ field, passes }) => passes(field(row))));
}

export { filterRows, matchesFilter };
export type { FilterCell, FilterCellOf, FilterFields, FilterRowsOptions };
