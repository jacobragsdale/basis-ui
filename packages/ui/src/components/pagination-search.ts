/* The page of a list the API pages, kept in the address as the search parameter `page`, counted from 1 as such APIs
 * count: `pageSearchSchema` for the route's `validateSearch`, and `usePageSearch` for the page, which reads it and
 * moves to another page, one history entry a move, so Back goes to the page before. A page the address cannot hold,
 * such as `?page=0` or `?page=x` from a link written by hand, opens the first, and the first page keeps no parameter.
 * A FilterBar's change goes back to the first page (filter-state.ts), since the old page may be past the new last. */

import { useNavigate, useSearch } from "@tanstack/react-router";
import { z } from "zod";

import { useTelemetry } from "#shell/telemetry.ts";

/** The search parameter `page`: a whole number from 1, absent for the first page and where the address names one it
 * cannot hold. */
type PageParameter = z.ZodCatch<z.ZodOptional<z.ZodInt>>;

/** The schema of a paged page's search parameters: `page`, from 1. */
type PageSearchSchema = z.ZodObject<{ readonly page: PageParameter }>;

/** The rows a page asks the API for, unless the page says: DataTable's own page size. */
const defaultPageSize = 50;

/** `value` when it is a page number, a whole number from 1, else none. */
function pageOrNone(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 ? value : undefined;
}

/** The schema, made once. A page it cannot read is absent, as the first page is, rather than `page: 1`: the router
 * writes a route's validated search back to the address, so a default would put `?page=1` there on every move. */
function makeSchema(): PageSearchSchema {
  return z.object({
    page: z
      .int()
      .min(1)
      .optional()
      .catch(({ value }) => pageOrNone(value)),
  });
}

const schema = makeSchema();

/** The Zod schema of the page number as a search parameter, `page`, for the route's `validateSearch`, so the router
 * types it for `useSearch`, `Link` and `navigate`: a whole number from 1, absent for the first page, and where the
 * address holds one it cannot read, so `?page=0` or `?page=x` opens the first. With a FilterBar's filters, extend theirs with it:
 * `filterSearchSchema(tradeFilters).extend(pageSearchSchema().shape)`.
 *
 * @use For the route of a page whose rows the API sends a page at a time, as its `validateSearch`; the page reads it
 * with `usePageSearch`. Rows the app holds all of are paged by DataTable itself.
 * @see usePageSearch, DataTable, filterSearchSchema */
function pageSearchSchema(): PageSearchSchema {
  return schema;
}

/** The page the search parameters name, from 1: the first unless they hold a page number. */
function readPage(search: unknown): number {
  return schema.parse(search ?? {}).page ?? 1;
}

/** Options of `usePageSearch`. */
interface PageSearchOptions {
  /** How many rows a page asks the API for; 50 unless set. */
  readonly pageSize?: number | undefined;
}

/** The page of the API's pages the address names, and how to move to another, as DataTable's `serverPages` takes
 * them. */
interface PageSearch {
  /** The page showing, from 1, as the address holds it: ask the API for this page. */
  readonly page: number;
  /** How many rows a page holds: ask the API for this many. */
  readonly pageSize: number;
  /** Moves to `page`, from 1, in a history entry of its own, keeping the route's other search parameters. */
  readonly onPageChange: (page: number) => void;
}

/** The page of a list the API pages, from the address's `page`, and the move to another. Its route's `validateSearch`
 * holds `pageSearchSchema()`. Ask the API for `page` and `pageSize`, and give the table the result with the API's
 * total: `<DataTable serverPages={{ ...pages, total: trades.data?.data.total }} />`.
 *
 * @use For a page whose rows the API sends a page at a time, as a list with `page` and `page_size` parameters. Back and
 * Forward step through the pages, a link opens one, and a FilterBar's change goes back to the first.
 * @see pageSearchSchema, DataTable, useFilters */
function usePageSearch({ pageSize = defaultPageSize }: PageSearchOptions = {}): PageSearch {
  const search: unknown = useSearch({ strict: false });
  const navigate = useNavigate();
  const telemetry = useTelemetry();
  const report = (failure: unknown): void => {
    telemetry.error(failure, { source: "page-search" });
  };
  return {
    onPageChange: (page) => {
      navigate({
        resetScroll: false,
        search: (previous: Readonly<Record<string, unknown>>) => {
          const rest = Object.fromEntries(
            Object.entries(previous).filter(([name]) => name !== "page"),
          );
          return page > 1 ? { ...rest, page } : rest;
        },
        to: ".",
      }).catch(report);
    },
    page: readPage(search),
    pageSize,
  };
}

export { pageSearchSchema, usePageSearch };
export type { PageSearch, PageSearchOptions, PageSearchSchema };
