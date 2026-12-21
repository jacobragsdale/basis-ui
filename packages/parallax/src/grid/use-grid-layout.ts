/* Grid and Pivot share one editable layout. Page filters apply only to the engine view. */

import { useState } from "react";

import type { Layout, LayoutInput } from "#layout/layout.ts";

/** A layout the grid changed, and the layout from the app it changed, as JSON. */
interface Edited {
  readonly from: string;
  readonly layout: Layout;
}

interface LayoutProps {
  readonly layout?: LayoutInput | undefined;
  readonly defaultLayout?: LayoutInput | undefined;
  readonly onLayoutChange?: ((layout: Layout) => void) | undefined;
}

function useGridLayout({
  layout,
  defaultLayout,
  onLayoutChange,
}: LayoutProps): readonly [LayoutInput, (next: Layout) => void] {
  // oxlint-disable-next-line react/hook-use-state -- read the initial layout once per mount.
  const [initial] = useState(() => defaultLayout ?? {});
  const [edited, setEdited] = useState<Edited | null>(null);
  const controlled = layout !== undefined && onLayoutChange !== undefined;
  const base = layout ?? initial;
  const given = layout === undefined || controlled ? "" : JSON.stringify(layout);
  const stands = !controlled && edited?.from === given;
  if (edited !== null && !stands) {
    // Forgotten, so that going back to the layout it was made to shows that layout.
    setEdited(null);
  }
  const shown = stands ? edited.layout : base;
  const change = (next: Layout): void => {
    if (!controlled) {
      setEdited({ from: given, layout: next });
    }
    onLayoutChange?.(next);
  };
  return [shown, change];
}

/** Controller edits append filters. Only the grid's own filters go to its editable chips and the app. */
function editableLayout(layout: Layout, count: number): Layout {
  return count === 0 ? layout : { ...layout, filters: layout.filters.slice(count) };
}

function useFilteredLayout(
  props: LayoutProps & { readonly externalFilters?: LayoutInput["filters"] },
): {
  readonly layout: LayoutInput;
  readonly change: (next: Layout) => void;
  readonly fromEngine: (next: Layout) => void;
  readonly editable: (layout: Layout | null) => Layout | null;
} {
  const [shown, change] = useGridLayout(props);
  const external = props.externalFilters ?? [];
  return {
    layout:
      external.length === 0
        ? shown
        : { ...shown, filters: [...external, ...(shown.filters ?? [])] },
    change,
    fromEngine: (next) => {
      change(editableLayout(next, external.length));
    },
    editable: (layout) => (layout === null ? null : editableLayout(layout, external.length)),
  };
}

export { useFilteredLayout, useGridLayout };
