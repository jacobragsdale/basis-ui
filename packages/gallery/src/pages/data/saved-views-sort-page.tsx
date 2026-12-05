/* The page SavedViews' tests open: its state a sort, shown as text, with a button that changes it and its views. */

import { SavedViews } from "@basis/ui";
import type { SavedViewStore } from "@basis/ui";
import { useState } from "react";
import type { ReactElement } from "react";

import type { Sort } from "./saved-views-test-helpers.ts";
import { WithQueryClient } from "./with-query-client.tsx";

/** The sort page's parts. */
function SortParts({ store }: { readonly store: SavedViewStore<Sort> }): ReactElement {
  const [sort, setSort] = useState<Sort>({ by: "issuer" });
  return (
    <>
      <p>Sorted by {sort.by}</p>
      <button
        type="button"
        onClick={() => {
          setSort({ by: "par" });
        }}
      >
        Sort by par
      </button>
      <SavedViews label="Views" store={store} state={sort} onApply={setSort} />
    </>
  );
}

/** A page whose state is a sort, shown as text, with its views and a button that changes it. */
function SortPage({ store }: { readonly store: SavedViewStore<Sort> }): ReactElement {
  return (
    <WithQueryClient>
      <SortParts store={store} />
    </WithQueryClient>
  );
}

export { SortPage, SortParts };
