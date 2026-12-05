/* What SavedViews' tests share: a page's state, a sort, and a store of its own for each test, seeded with two views,
 * the second the default. The page itself is saved-views-sort-page.tsx. */

import { browserViewStore } from "@basis/ui";

interface Sort {
  readonly by: string;
}

function parseSort(state: unknown): Sort | undefined {
  return typeof state === "object" &&
    state !== null &&
    "by" in state &&
    typeof state.by === "string"
    ? { by: state.by }
    : undefined;
}

/** A store of its own for each test, in a storage of its own, seeded with `json` when given. */
function storeWith(json?: string): ReturnType<typeof browserViewStore<Sort>> {
  const key = `test.${String(Math.random())}`;
  if (json !== undefined) {
    localStorage.setItem(`basis-ui-views:${key}`, json);
  }
  return browserViewStore({ key, parse: parseSort });
}

const seeded = JSON.stringify({
  defaultId: "fund",
  views: [
    { id: "book", name: "By book", state: { by: "book" } },
    { id: "fund", name: "By fund", state: { by: "fund" } },
  ],
});

export { seeded, storeWith };
export type { Sort };
