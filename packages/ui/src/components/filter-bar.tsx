/* The filter bar: a page's filters over its table, grid or list, each a control by its kind, and a chip for each active
 * filter that clears it, with one button that clears them all. The filters live in the page's search parameters, read
 * and written by `useFilters`, so a filtered view survives a reload, can be sent as a link, and Back and Forward step
 * through it; the route types them with `filterSearchSchema`. A saved view stores and restores `values` through
 * `setAll`, and sits in the bar's `actions`. filter-chips.tsx holds the chips, and where the focus goes as they clear.
 * A `resultCount` is a status line, there from the first render, so a screen reader says each new count and not the
 * first. */

import { cn } from "cn";
import { useRef } from "react";
import type { ReactElement, ReactNode, RefObject } from "react";

import { activeFilters, focusControl } from "./filter-active.ts";
import { FilterChips } from "./filter-chips.tsx";
import { FilterControl } from "./filter-controls.tsx";
import type { AnyFilterValue, FilterDefinition, FilterDefinitions } from "./filter-definitions.ts";
import type { FilterState, FilterWrite } from "./filter-state.ts";

interface FilterBarProps<TFilters extends FilterDefinitions> {
  /** The page's filters and their values, as `useFilters` returns them. */
  readonly filters: FilterState<TFilters>;
  /** The name of the bar's search landmark; "Filters" unless set. */
  readonly label?: string | undefined;
  /** What sits at the end of the controls, such as the page's saved views. */
  readonly actions?: ReactNode;
  /** How many rows the filters keep, said in a status line under the controls, as "12 results", which a screen
   * reader reads out each time it changes; no line unless set. */
  readonly resultCount?: number | undefined;
  readonly className?: string | undefined;
}

const counts = new Intl.NumberFormat("en-US");

/** The rows the filters keep, as a status line: "12 results". */
function ResultCount({ count }: { readonly count: number }): ReactElement {
  return (
    <output
      aria-live="polite"
      data-slot="filter-bar-count"
      className="text-sm text-muted-foreground tabular-nums"
    >
      {`${counts.format(count)} ${count === 1 ? "result" : "results"}`}
    </output>
  );
}

/** The filters' controls, in the bar's order, and the page's actions at their end. */
function ControlsRow({
  entries,
  values,
  onChange,
  actions,
  ref,
}: {
  readonly entries: readonly (readonly [string, FilterDefinition])[];
  readonly values: Readonly<Record<string, AnyFilterValue | undefined>>;
  readonly onChange: (name: string, value: AnyFilterValue | undefined, write?: FilterWrite) => void;
  readonly actions: ReactNode;
  readonly ref: RefObject<HTMLDivElement | null>;
}): ReactElement {
  return (
    <div ref={ref} className="flex flex-wrap items-start gap-3">
      {entries.map(([name, definition]) => (
        <FilterControl
          key={name}
          definition={definition}
          value={values[name]}
          onChange={(value, write) => {
            onChange(name, value, write);
          }}
        />
      ))}
      {actions === undefined ? null : (
        <div data-slot="filter-bar-actions" className="ml-auto flex items-center gap-2 self-end">
          {actions}
        </div>
      )}
    </div>
  );
}

/** A bar of the page's filters, kept in its address's search parameters, with a chip for each active filter.
 *
 * @use For filtering a page's table, grid or list by its fields: text, a choice, several choices, a range of days or
 * a range of numbers. Define the filters with `defineFilters`, give the route `filterSearchSchema(filters)` as its
 * `validateSearch`, and give the bar `useFilters(filters)`; filter the rows with `filterRows`, or send `values` to the
 * API. For a search box over one DataTable, DataTable's own filter is enough.
 * @see defineFilters, filterSearchSchema, useFilters, filterRows, DataTable, Page
 *
 * @controls
 * - search "{label}": the bar, a search landmark, named "Filters" unless `label` is set.
 * - searchbox "{filterLabel}": a text filter, named by its definition's `label`; the address changes once typing
 *   pauses.
 * - combobox "{filterLabel}": a choice filter, a Select whose options are named by their labels, "Any" first, or a
 *   multiChoice filter's text box, whose options appear as you type.
 * - group "{filterLabel}": a numberRange filter, holding the textboxes "Min" and "Max".
 * - list "Active filters": a chip for each active filter.
 * - button "Clear {filterLabel}": an active filter's chip, which clears it.
 * - button "Clear all": clears every filter, while any is active.
 * - status holding "{count} results": with `resultCount`, "1 result" for one.
 *
 * @example
 * ```tsx
 * import { DataTable, FilterBar, defineFilters, filterRows, filterSearchSchema, useFilters } from "@basis/ui";
 * import { createRootRoute, createRoute } from "@tanstack/react-router";
 *
 * // Once, outside any component: the filters, each by its search parameter.
 * const tradeFilters = defineFilters({
 *   issuer: { kind: "text", label: "Issuer" },
 *   book: { kind: "choice", label: "Book", options: ["Rates", "Credit"] },
 *   settles: { kind: "dateRange", label: "Settles" },
 *   par: { kind: "numberRange", label: "Par" },
 * });
 *
 * // The route types its search parameters by the filters.
 * export const tradesRoute = createRoute({
 *   getParentRoute: () => createRootRoute(),
 *   path: "/trades",
 *   validateSearch: filterSearchSchema(tradeFilters),
 * });
 *
 * // In the page's component: the filters from the address, and the rows they keep.
 * const trades = [{ book: "Rates", id: "t1", issuer: "Treasury", par: 5_000_000, settles: "2026-11-10" }];
 * const filters = useFilters(tradeFilters);
 * const shown = filterRows(trades, {
 *   fields: { book: (row) => row.book, issuer: (row) => row.issuer, par: (row) => row.par, settles: (row) => row.settles },
 *   filters: tradeFilters,
 *   values: filters.values,
 * });
 *
 * <>
 *   <FilterBar filters={filters} resultCount={shown.length} />
 *   <DataTable
 *     label="Trades"
 *     columns={[{ header: "Issuer", id: "issuer", value: (row: (typeof trades)[number]) => row.issuer }]}
 *     data={shown}
 *     getRowId={(row) => row.id}
 *   />
 * </>;
 * ```
 */
function FilterBar<TFilters extends FilterDefinitions>({
  filters,
  label = "Filters",
  actions,
  resultCount,
  className,
}: FilterBarProps<TFilters>): ReactElement {
  const row = useRef<HTMLDivElement>(null);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- each control and chip sets the filter it was made for, by its name, with a value of its kind, which TypeScript cannot follow through `Object.entries`.
  const state = filters as unknown as FilterState<FilterDefinitions>;
  const { set, clear, clearAll } = state;
  const values: Readonly<Record<string, AnyFilterValue | undefined>> = state.values;
  const entries: readonly (readonly [string, FilterDefinition])[] = Object.entries(state.filters);
  const active = activeFilters(entries, values);
  return (
    <div
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- happy-dom, which an app's tests run in without a browser, does not know `<search>`, and Playwright's role queries do not give it its role.
      role="search"
      aria-label={label}
      data-slot="filter-bar"
      className={cn("flex flex-col gap-3", className)}
    >
      <ControlsRow ref={row} entries={entries} values={values} onChange={set} actions={actions} />
      {active.length === 0 ? null : (
        <FilterChips
          active={active}
          onClear={clear}
          onClearAll={clearAll}
          onFocusControl={(name) => {
            focusControl(row.current, entries, name);
          }}
        />
      )}
      {resultCount === undefined ? null : <ResultCount count={resultCount} />}
    </div>
  );
}

export { FilterBar };
export type { FilterBarProps };
