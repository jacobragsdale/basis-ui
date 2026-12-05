/* The item a FormEntityField shows for the value its form's field holds. The field holds a value, such as an issuer's
 * id, and the picker an item, so the field keeps the item last chosen while the value is still its, and otherwise
 * finds the item through `find`, or the app's own search for the value, as an edit form opened on an id must: none
 * while the field is empty, as after `form.reset()`, and none while the value finds nothing. The lookup goes through
 * TanStack Query, as the picker's searches do. FormSecurityField's form-security-held.ts does the same for an
 * identifier. */

import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";

import type { EntitySearch } from "./entity-search.ts";

/** Finds the item a value names, or `null` when none does; pass `signal` on to the request. */
type EntityFind<TItem> = (value: string, signal: AbortSignal) => Promise<TItem | null>;

interface HeldOptions<TItem> {
  /** What the field holds: a value, or nothing while empty. */
  readonly value: string | null | undefined;
  readonly search: EntitySearch<TItem>;
  readonly find: EntityFind<TItem> | undefined;
  readonly itemValue: (item: TItem) => string;
}

/** The item the picker shows for the field's value, and the choice that sets it. */
function useHeldEntity<TItem>({ value, search, find, itemValue }: HeldOptions<TItem>): {
  readonly item: TItem | null;
  readonly choose: (item: TItem | null) => void;
} {
  const [chosen, setChosen] = useState<TItem | null>(null);
  const own = useId();
  const held = value ?? "";
  const ours = chosen !== null && itemValue(chosen) === held;
  const found = useQuery({
    enabled: held !== "" && !ours,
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
  return { choose: setChosen, item: ours ? chosen : lookedUp };
}

export { useHeldEntity };
export type { EntityFind };
