/* The record a MasterDetail shows, as its page's address holds it: one search parameter, `selected` unless named
 * otherwise, read through the router's `useSearch` and written through `navigate`, so a selection is a link and Back
 * and Forward step through what was selected. A selection is a history entry of its own unless the caller replaces the
 * one it made, as stepping through a list with the arrow keys should. A change keeps the page where it is scrolled and
 * the route's other search parameters, a FilterBar's among them. */

import { useNavigate, useSearch } from "@tanstack/react-router";
import { z } from "zod";

import { useTelemetry } from "#shell/telemetry.ts";

/** The search parameter that holds the selection unless a page names another. */
const defaultParameter = "selected";

/** How a selection is written to the address. */
interface SelectionWrite {
  /** Replace the current history entry rather than adding one, so Back skips this change; false unless set. */
  readonly replace?: boolean | undefined;
}

/** The selected record's id as the address holds it, and how to change it. */
interface MasterDetailSelection {
  /** The selected record's id, or `undefined` when none is. */
  readonly selected: string | undefined;
  /** Selects the record with this id, or none for `undefined`. */
  readonly select: (id?: string, write?: SelectionWrite) => void;
  /** Selects none. */
  readonly clear: () => void;
}

/** The Zod schema of a MasterDetail's selection in its route's search parameters: one optional parameter of text, any
 * other value read as none, so a stale link opens with nothing selected rather than failing the page. Give it to the
 * route's `validateSearch`, or `.extend` another schema with its shape, such as a FilterBar's. Name the parameter the
 * page's `useMasterDetailSelection` reads, `"selected"` unless it names another.
 *
 * @use For the route of a page with a MasterDetail, with the same parameter as its `useMasterDetailSelection`.
 * @see MasterDetail, useMasterDetailSelection, filterSearchSchema */
function masterDetailSearchSchema<const TParameter extends string>(
  parameter: TParameter,
): z.ZodObject<Record<TParameter, z.ZodCatch<z.ZodOptional<z.ZodString>>>> {
  // Zod reads the value `catch` is given in place of one it cannot take: here, none.
  // oxlint-disable-next-line unicorn/no-useless-undefined -- `undefined` is the value Zod reads in place of a bad one, not a missing argument.
  const value = z.string().min(1).optional().catch(undefined);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the shape's one key is `parameter`, which TypeScript cannot follow through a computed key.
  return z.object({ [parameter]: value } as Record<TParameter, typeof value>);
}

/** The search parameters with `parameter` set to `id`, or removed for none. */
function withSelection(
  previous: Readonly<Record<string, unknown>>,
  parameter: string,
  id: string | undefined,
): Record<string, unknown> {
  const rest = Object.fromEntries(Object.entries(previous).filter(([name]) => name !== parameter));
  return id === undefined || id === "" ? rest : { ...rest, [parameter]: id };
}

/** The selected record of a page's MasterDetail, read from its address's search parameter and written back to it.
 * Its route's `validateSearch` takes `masterDetailSearchSchema` with the same parameter.
 *
 * @use For a page with a MasterDetail: call it once, mark the list's selected item from `selected`, call `select` when
 * an item is chosen, and show the record `selected` names in the detail. Back and Forward restore the selection, and a
 * link to the page opens it.
 * @see MasterDetail, MasterDetailItem, masterDetailSearchSchema, useFilters */
function useMasterDetailSelection(parameter: string = defaultParameter): MasterDetailSelection {
  const search: unknown = useSearch({ strict: false });
  const value: unknown =
    typeof search === "object" && search !== null ? Reflect.get(search, parameter) : undefined;
  const selected = typeof value === "string" && value !== "" ? value : undefined;
  const navigate = useNavigate();
  const telemetry = useTelemetry();
  const report = (failure: unknown): void => {
    telemetry.error(failure, { source: "master-detail" });
  };
  const select = (id?: string, { replace = false }: SelectionWrite = {}): void => {
    navigate({
      replace,
      resetScroll: false,
      search: (previous: Readonly<Record<string, unknown>>) =>
        withSelection(previous, parameter, id),
      to: ".",
    }).catch(report);
  };
  return {
    clear: () => {
      select();
    },
    select,
    selected,
  };
}

export { masterDetailSearchSchema, useMasterDetailSelection };
export type { MasterDetailSelection, SelectionWrite };
