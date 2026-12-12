/* `<Pivot>`: a pivot table with its settings beside it, as Excel's PivotTable and its field list. The settings edit
 * the same layout the grid shows, so `onLayoutChange` takes every change, whether the user moves a field, sorts,
 * resizes or opens a group. Double-clicking a value opens the rows behind it in a grid below, until the pivot's
 * groups or filters change. The table is `<Grid>`, drawn on its canvas; the settings are `@basis/ui`'s components.
 * Maximize, in the table's toolbar, makes the whole pivot fill the window, settings and rows behind a value with it. */

import { Button, PanelLeftIcon } from "@basis/ui";
import { useId, useImperativeHandle, useRef, useState } from "react";
import type { ReactNode, Ref, RefObject } from "react";

import type { ExportFormat } from "#engine/messages.ts";
import type { DistinctValues } from "#engine/view-types.ts";
import type { GridSelection } from "#grid/actions.ts";
import type { SourceField } from "#grid/fields.ts";
import { Grid } from "#grid/grid.tsx";
import type { GridProps } from "#grid/grid.tsx";
import type { DrawStats } from "#grid/paint/stats.ts";
import type { GridHandle } from "#grid/use-grid-handles.ts";
import { useGridLayout } from "#grid/use-grid-layout.ts";
import type { ValueSource } from "#grid/value-picker.tsx";
import { checkLayout } from "#layout/layout.ts";
import type { Layout } from "#layout/layout.ts";
import { Maximizable } from "#react/maximize-parts.tsx";
import type { MaximizeFrame } from "#react/maximize-parts.tsx";
import type { AnyRow, ChangedLayout, LayoutFor } from "#layout/typed.ts";
import type { Dataset } from "#react/use-dataset.ts";

import { DrillRows } from "./drill-rows.tsx";
import { HeaderMeasureMenu } from "./measure-menu.tsx";
import { PivotPanel } from "./pivot-panel.tsx";
import { useDrill } from "./use-drill.ts";

interface PivotProps<TRow extends AnyRow = AnyRow> {
  /** The dataset to pivot, from `useDataset`. */
  readonly dataset: Dataset<TRow>;
  /** The pivot: its row and column groups, values, filters, sorts, formats and widths, naming only the columns of a
   * dataset of rows of a known type. */
  readonly layout?: LayoutFor<TRow> | undefined;
  /** Initial settings read once. With defaultLayout, onLayoutChange observes edits the grid keeps itself. */
  readonly defaultLayout?: LayoutFor<NoInfer<TRow>> | undefined;
  /** Page filters applied alongside editable filters. These stay out of the chips and onLayoutChange. */
  readonly externalFilters?: LayoutFor<NoInfer<TRow>>["filters"] | undefined;
  /** Takes every change the user makes, as a whole `Layout` that names only the dataset's columns, so the setter of a
   * `useState<LayoutFor<Row>>` takes it. Without it, the pivot keeps the changes itself until `layout` changes. */
  readonly onLayoutChange?: ((layout: ChangedLayout<TRow>) => void) | undefined;
  /** Takes the reason the pivot shows in place of its data, or for a change the engine refused, whenever it changes, and
   * null once it clears: a layout the engine cannot open, such as a saved one that names a column the API dropped,
   * which the app may then reset. */
  readonly onError?: ((error: string | null) => void) | undefined;
  /** The table's toolbar, as `<Grid>` takes it. */
  readonly toolbar?: GridProps["toolbar"];
  /** Whether the settings start open; they do by default. */
  readonly defaultSettingsOpen?: boolean | undefined;
  /** What screen readers call the table, and its settings as `Exposure settings`; the table is the dataset's name and
   * the settings "Pivot settings" by default. */
  readonly label?: string | undefined;
  /** The date the data is for, as `YYYY-MM-DD`, which the table's status bar, and that of the rows behind a value,
   * show as `as of 2026-11-06`; as `<Grid>` takes it. */
  readonly asOf?: string | undefined;
  /** Age in milliseconds after which the status bar highlights the source timestamp as stale. */
  readonly staleAfter?: number | undefined;
  /** The table's grid: its drawing counters, export, and a column's values. */
  readonly ref?: Ref<GridHandle> | undefined;
}

/** The grid's handle, once it is drawn. */
function handleOf(grid: RefObject<GridHandle | null>): GridHandle {
  if (grid.current === null) {
    throw new Error("The pivot's grid is not drawn yet.");
  }
  return grid.current;
}

/** The pivot's ref, which is its grid's. */
function useHandle(ref: PivotProps["ref"], grid: RefObject<GridHandle | null>): void {
  useImperativeHandle(ref, () => ({
    distinctValues: async (
      column: string,
      search: string,
      limit: number,
    ): Promise<DistinctValues> => handleOf(grid).distinctValues(column, search, limit),
    drawStats: (): DrawStats => handleOf(grid).drawStats(),
    export: (format: ExportFormat): void => {
      handleOf(grid).export(format);
    },
    copy: async (withHeaders?: boolean): Promise<void> => handleOf(grid).copy(withHeaders),
    getSelection: (): GridSelection | null => handleOf(grid).getSelection(),
    scrollTo: (row: number, column?: string): void => {
      handleOf(grid).scrollTo(row, column);
    },
  }));
}

interface SettingsProps {
  /** The pivot's label, which names its settings as `Exposure settings`; "Pivot settings" without one. */
  readonly label: string | undefined;
  readonly layout: Layout | null;
  readonly fields: readonly SourceField[];
  readonly source: ValueSource;
  readonly onChange: (layout: Layout) => void;
  readonly defaultOpen: boolean;
}

/** The settings' side: the button that shows or hides them, and the panel. */
function Settings({
  label,
  layout,
  fields,
  source,
  onChange,
  defaultOpen,
}: SettingsProps): ReactNode {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <aside
      aria-label={`${label ?? "Pivot"} settings`}
      data-open={open}
      className="flex w-75 shrink-0 flex-col overflow-hidden rounded-xl border bg-card text-sm text-card-foreground data-[open=false]:w-auto"
    >
      <div className="flex items-center gap-2 px-2.5 py-1.5">
        {open ? <h2 className="flex-1 text-sm font-medium">Fields</h2> : null}
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={open ? "Hide settings" : "Show settings"}
          aria-expanded={open}
          aria-controls={id}
          onClick={() => {
            setOpen(!open);
          }}
        >
          <PanelLeftIcon />
        </Button>
      </div>
      {open && layout !== null ? (
        <PivotPanel id={id} layout={layout} fields={fields} source={source} onChange={onChange} />
      ) : null}
    </aside>
  );
}

/** The rows behind the value double-clicked, or entered, below the table, until they are closed. */
function Drilled({
  source: { dataset, asOf, externalFilters },
  drill,
  setDrill,
}: Pick<ReturnType<typeof useDrill>, "drill" | "setDrill"> & {
  readonly source: Pick<PivotProps, "dataset" | "asOf" | "externalFilters">;
}): ReactNode {
  return drill === null ? null : (
    <DrillRows
      dataset={dataset}
      asOf={asOf}
      drill={drill}
      externalFilters={externalFilters}
      onChange={setDrill}
      onClose={() => {
        setDrill(null);
      }}
    />
  );
}

/** The pivot inside its maximizing frame: `root` is its element, which `maximizing` makes fill the window. */
type PivotFrameProps = PivotProps & MaximizeFrame;

/** The pivot's element: its settings, its table, and the rows behind a value. */
function PivotFrame(props: PivotFrameProps): ReactNode {
  const { dataset, toolbar, label, ref, defaultSettingsOpen = true, root, maximizing } = props;
  const [shown, change] = useGridLayout(props);
  const checked = checkLayout(shown);
  const valid = checked.ok ? checked.layout : null;
  const [fields, setFields] = useState<readonly SourceField[]>([]);
  const { drill, onChange, onDrill, setDrill } = useDrill(valid, change);
  const grid = useRef<GridHandle>(null);
  useHandle(ref, grid);
  const source: ValueSource = async (...args) => handleOf(grid).distinctValues(...args);
  return (
    <div
      {...maximizing.props}
      ref={root}
      data-slot="pivot"
      className="flex h-full min-h-0 gap-3 data-maximized:fixed data-maximized:inset-4 data-maximized:z-50 data-maximized:h-auto data-maximized:rounded-xl data-maximized:border data-maximized:bg-background data-maximized:p-3 data-maximized:shadow-md"
    >
      <Settings
        label={label}
        layout={valid}
        fields={fields}
        source={source}
        onChange={onChange}
        defaultOpen={defaultSettingsOpen}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="min-h-0 flex-1">
          <Grid
            ref={grid}
            dataset={dataset}
            layout={shown}
            externalFilters={props.externalFilters}
            onLayoutChange={onChange}
            onError={props.onError}
            toolbar={toolbar}
            label={label}
            asOf={props.asOf}
            staleAfter={props.staleAfter}
            onDrill={onDrill}
            onFieldsChange={setFields}
            measureMenu={HeaderMeasureMenu}
          />
        </div>
        <Drilled source={props} drill={drill} setDrill={setDrill} />
      </div>
    </div>
  );
}

/** A pivot table and its settings, which can fill the window together.
 *
 * @use For a pivot table the user rearranges, with its field list beside it, as Excel's PivotTable. For a pivot the app
 * fixes, give a Grid a layout with `group_by`, `split_by` and `measures`.
 * @see ParallaxProvider, useDataset, Grid, drillLayout, LayoutInput, encodeLayout, decodeLayout
 *
 * @example
 * ```tsx
 * import { Pivot, useDataset } from "@basis/ui/analytics";
 * import type { LayoutInput } from "@basis/ui/analytics";
 * import { useState } from "react";
 * import type { ReactNode } from "react";
 *
 * // The generated client's call for an Arrow route, as in `(await listPositions()).data.arrayBuffer()`.
 * declare const positionsBytes: () => Promise<ArrayBuffer>;
 *
 * export function Exposure(): ReactNode {
 *   const positions = useDataset("positions", positionsBytes, { primaryKey: "position_id" });
 *   const [layout, setLayout] = useState<LayoutInput>({
 *     group_by: ["fund"],
 *     split_by: ["asset_class"],
 *     measures: [{ aggregate: "sum", column: "market_value_usd" }],
 *   });
 *   return <Pivot dataset={positions} layout={layout} onLayoutChange={setLayout} />;
 * }
 * ```
 */
function Pivot<TRow extends AnyRow = AnyRow>(props: PivotProps<TRow>): ReactNode;
function Pivot(props: PivotProps): ReactNode {
  return (
    <Maximizable label={props.label ?? props.dataset.name}>
      {({ root, maximizing }) => <PivotFrame {...props} root={root} maximizing={maximizing} />}
    </Maximizable>
  );
}

export { Pivot };
export type { PivotProps };
