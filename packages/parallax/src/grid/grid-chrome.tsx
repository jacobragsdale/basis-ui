/* The toolbar and the group panel above a Grid, as its toolbar setting and layout allow. */

import type { ReactNode, RefObject } from "react";

import type { ExportFormat } from "#engine/messages.ts";
import type { Layout } from "#layout/layout.ts";

import { isPivotLayout } from "./edit.ts";
import type { SourceField } from "./fields.ts";
import { GroupPanel } from "./group-panel.tsx";
import { allParts } from "./parts.ts";
import type { ToolbarParts } from "./parts.ts";
import type { GridSnapshot } from "./snapshot.ts";
import { GridToolbar } from "./toolbar.tsx";

/** The toolbar's parts for a layout: a pivot's columns are its measures, and its grand total is a row of its own. */
function partsOf(
  toolbar: boolean | Partial<ToolbarParts> | undefined,
  layout: Layout | null,
): ToolbarParts | null {
  if (toolbar === false || layout === null) {
    return null;
  }
  const parts = toolbar === true || toolbar === undefined ? allParts : { ...allParts, ...toolbar };
  return isPivotLayout(layout) ? { ...parts, columns: false, totals: false } : parts;
}

interface GridChromeProps {
  readonly layout: Layout | null;
  readonly fields: readonly SourceField[];
  readonly snapshot: GridSnapshot;
  readonly change: (layout: Layout) => void;
  readonly toolbar: boolean | Partial<ToolbarParts> | undefined;
  readonly batchActions: ((selectedCount: number) => ReactNode) | undefined;
  readonly onExport: (format: ExportFormat) => void;
  readonly refs: {
    readonly search: RefObject<HTMLInputElement | null>;
    readonly groupPanel: RefObject<HTMLElement | null>;
  };
}

/** The toolbar and the group panel above the grid, as its toolbar setting and its layout allow. */
function GridChrome({
  layout,
  fields,
  snapshot,
  change,
  toolbar,
  batchActions,
  onExport,
  refs,
}: GridChromeProps): ReactNode {
  const parts = partsOf(toolbar, layout);
  if (parts === null || layout === null) {
    return null;
  }
  const selected = snapshot.selectedRows ?? 0;
  return (
    <>
      <GridToolbar
        layout={layout}
        fields={fields}
        parts={parts}
        onChange={change}
        onExport={onExport}
        searchRef={refs.search}
        batchActions={selected > 0 && batchActions !== undefined ? batchActions(selected) : null}
      />
      {parts.group && !isPivotLayout(layout) ? (
        <GroupPanel
          layout={layout}
          dropping={snapshot.overPanel}
          onChange={change}
          panelRef={refs.groupPanel}
        />
      ) : null}
    </>
  );
}

export { GridChrome };
