/* The item a FormEntityField shows for the value its form's field holds. The field holds a value, such as an issuer's
 * id, and the picker an item, so the field keeps the item last chosen while the value is still its, and otherwise
 * finds the item through `find`, or the app's own search for the value, as an edit form opened on an id must: none
 * while the field is empty, as after `form.reset()`, and none while the value finds nothing. The lookup goes through
 * TanStack Query, as the picker's searches do, and a lookup that fails says so under the field. FormSecurityField's form-security-held.ts does the same for an
 * identifier. */

import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";

import type { EntitySearch } from "./entity-search.ts";

/** Finds the item a value names, or `null` when none does; pass `signal` on to the request. */
type EntityFind<TItem> = (value: string, signal: AbortSignal) => Promise<TItem | null>;

interface HeldOptions<TItem> {
  readonly search: EntitySearch<TItem>;
  readonly find: EntityFind<TItem> | undefined;
  readonly itemValue: (item: TItem) => string;
  /** The fewest characters `search` is called with, as the picker's: a value shorter is not searched for. */
  readonly minLength: number;
}

/** The item the picker shows for `value`, what the field holds, or nothing while empty; the choice that sets it; and
 * the lookup's failure, or `null`. */
function useHeldEntity<TItem>(
  { search, find, itemValue, minLength }: HeldOptions<TItem>,
  value: string | null | undefined,
): {
  readonly item: TItem | null;
  readonly choose: (item: TItem | null) => void;
  readonly error: Error | null;
} {
  const [chosen, setChosen] = useState<TItem | null>(null);
  const own = useId();
  const held = value ?? "";
  const ours = chosen !== null && itemValue(chosen) === held;
  // Without `find`, the value is searched for as typed text is, so an API that refuses short text is never sent it.
  const searchable = find !== undefined || held.trim().length >= minLength;
  const found = useQuery({
    enabled: held !== "" && !ours && searchable,
    queryFn: async ({ signal }) => {
      if (find !== undefined) {
        return find(held, signal);
      }
      const items = await search(held, signal);
      return items.find((item) => itemValue(item) === held) ?? null;
    },
    queryKey: ["basis", "form-entity-field", own, held],
  });
  const lookedUp = held === "" ? null : (found.data ?? null);
  return {
    choose: setChosen,
    error: held === "" || ours ? null : found.error,
    item: ours ? chosen : lookedUp,
  };
}

/** A field's errors, with a line for its lookup's failure, so the field says why its picker shows no item. */
function withLookupError<TEntry>(
  errors: readonly TEntry[] | undefined,
  failure: Error | null,
): readonly (TEntry | string)[] | undefined {
  return failure === null
    ? errors
    : [...(errors ?? []), `The item this field holds could not be found: ${failure.message}`];
}

export { useHeldEntity, withLookupError };
export type { EntityFind };
