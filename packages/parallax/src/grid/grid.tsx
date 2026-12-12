/* `<Grid>`: a data grid and pivot table drawn on a Canvas 2D surface, for desktops without a GPU.
 * Opens a view with `useView`, takes frames outside React, and redraws only changed visible cells so CPU and Citrix
 * stay idle. User edits (sort, width, filter, groups) pass a new layout to `onLayoutChange`. Overflow shows `###` with
 * hover tooltips; copying puts full-precision TSV on the clipboard; rows select by checkbox or focus. */

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode, Ref, RefObject } from "react";

import type { ExportFormat } from "#engine/messages.ts";
import type { Layout } from "#layout/layout.ts";
import { Maximizable } from "#react/maximize-parts.tsx";
import type { MaximizeFrame } from "#react/maximize-parts.tsx";
import type { Dataset } from "#react/use-dataset.ts";
import { useParallaxTheme } from "#react/use-theme.ts";
import { useErrorReport, useView } from "#react/use-view.ts";
import type { View } from "#react/use-view.ts";

import { GridController } from "./controller.ts";
import { readFields } from "./fields.ts";
import type { SourceField } from "./fields.ts";
import { GridBody } from "./grid-body.tsx";
import { GridChrome } from "./grid-chrome.tsx";
import type { MeasureMenuProps } from "./grid-menu.tsx";
import type { GridSnapshot } from "./snapshot.ts";
import { StatusBar } from "./status-bar.tsx";
import type { ToolbarParts } from "./parts.ts";
import { rowKeyOf, rowSelectionOf } from "./types.ts";
import type {
  AnyRow,
  ChangedLayout,
  DrillRequest,
  GridEventProps,
  GridRowSelection,
  LayoutFor,
} from "./types.ts";
import { useHandles } from "./use-grid-handles.ts";
import type { GridHandle } from "./use-grid-handles.ts";
import { useFilteredLayout } from "./use-grid-layout.ts";

interface GridBaseProps<TRow extends AnyRow = AnyRow> {
  /** The dataset to show, from `useDataset`. */
  readonly dataset: Dataset<TRow>;
  /** The view: grouping, sorting, filters, formats and widths. The dataset is `dataset`'s. Left out, the grid shows
   * every column in the table's order, each by its API's display format. A dataset of rows of a known type,
   * `useDataset<Position>`, takes only its columns' names. */
  readonly layout?: LayoutFor<TRow> | undefined;
  /** Initial settings read once. With defaultLayout, onLayoutChange observes edits the grid keeps itself. */
  readonly defaultLayout?: LayoutFor<NoInfer<TRow>> | undefined;
  /** Page filters applied alongside editable filters. These stay out of the chips and onLayoutChange. */
  readonly externalFilters?: LayoutFor<NoInfer<TRow>>["filters"] | undefined;
  /** Takes every change the user makes, as a whole `Layout` that names only the dataset's columns, so the setter of a
   * `useState<LayoutFor<Row>>` takes it. Without it, the grid keeps the changes itself until `layout` changes. */
  readonly onLayoutChange?: ((layout: ChangedLayout<TRow>) => void) | undefined;
  /** Takes the reason the grid shows in place of its data, or for a change the engine refused, whenever it changes, and
   * null once it clears: a layout the engine cannot open, such as a saved one that names a column the API dropped,
   * which the app may then reset. */
  readonly onError?: ((error: string | null) => void) | undefined;
  /** The toolbar above the grid: true shows all of it, false hides it, and an object turns parts off, such as
   * `{ export: false }` for a small tile. */
  readonly toolbar?: boolean | Partial<ToolbarParts> | undefined;
  /** `fill` takes the height its container gives; `auto` sizes the grid to its rows, up to `maxHeight`. */
  readonly height?: "fill" | "auto" | undefined;
  /** The tallest an `auto` grid's rows grow, in CSS pixels, before they scroll: 480 by default, and never past 8,192,
   * a canvas's height a browser draws at every ratio of a Windows desktop's scaling. */
  readonly maxHeight?: number | undefined;
  /** Takes a double click on a pivot's value, or Enter on it, which asks for the rows behind its group. */
  readonly onDrill?: ((request: DrillRequest) => void) | undefined;
  /** What screen readers call the grid; the dataset's name by default. */
  readonly label?: string | undefined;
  /** The date the data is for, the business date, as `YYYY-MM-DD`, such as `"2026-11-06"`. The status bar shows
   * `as of 2026-11-06`, with no age, and About this data keeps the time the source was read. Without it, the bar shows
   * the time the source was read and how long ago, when `useDataset`'s `sourceAsOfMicros` gives one, and no "as of"
   * otherwise: never the time the browser loaded the table. A string that is not a calendar date shows an `ERROR` line
   * there, with the fix, in place of the date. */
  readonly asOf?: string | undefined;
  /** Age in milliseconds after which the status bar highlights the source timestamp as stale. */
  readonly staleAfter?: number | undefined;
  /** Contextual actions shown in the toolbar while one or more rows are selected. */
  readonly batchActions?: ((selectedCount: number) => ReactNode) | undefined;
  /** A pivot measure header's menu, which the pivot gives the grid. Without it, a measure's header has no menu. */
  readonly measureMenu?: ((props: MeasureMenuProps) => ReactNode) | undefined;
  /** Takes the dataset's columns when the view opens, and again whenever they change, as the pivot's field list
   * reads them. */
  readonly onFieldsChange?: ((fields: readonly SourceField[]) => void) | undefined;
  /** The grid's handle: `drawStats()`, `export(format)` as `xlsx` or `csv`, and `distinctValues(column, search)`. */
  readonly ref?: Ref<GridHandle> | undefined;
}

type GridProps<TRow extends AnyRow = AnyRow> = GridBaseProps<TRow> &
  GridEventProps &
  GridRowSelection<TRow>;

const defaultMaxHeight = 480;
/** The tallest an auto grid grows, in CSS pixels: its canvas, as tall, stays within what a browser draws. */
const mostAutoHeight = 8192;

/** A dataset the view does not open on yet: the grid opens its view once it knows the rows it shows first. */
function held(dataset: Dataset): Dataset {
  return { ...dataset, status: "idle" };
}

/** The grid's state: its controller, what React shows of it, its view, and the dataset's columns. */
interface GridState {
  readonly controller: GridController;
  readonly snapshot: GridSnapshot;
  readonly view: View;
  readonly editable: Layout | null;
  readonly fields: readonly SourceField[];
  readonly change: (layout: Layout) => void;
}

/** The dataset's columns, from the schema the view opened with, which `onFieldsChange` hears of when they change. */
function useFields(
  schema: Uint8Array | null,
  onFieldsChange: GridProps["onFieldsChange"],
): readonly SourceField[] {
  const fields = useMemo(() => readFields(schema ?? new Uint8Array()), [schema]);
  useEffect(() => {
    onFieldsChange?.(fields);
  }, [fields, onFieldsChange]);
  return fields;
}

/** Opens the grid's view on the controller, which takes its frames, and keeps the controller's inputs current. */
function useGrid(props: GridProps): GridState {
  const { dataset, height = "fill", maxHeight = defaultMaxHeight, onFieldsChange } = props;
  const { layout, change, fromEngine, editable } = useFilteredLayout(props);
  // oxlint-disable-next-line react/hook-use-state -- one controller for the grid's life, made once; nothing sets it.
  const [controller] = useState(() => new GridController());
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const { opening } = snapshot;
  const view = useView(opening === null ? held(dataset) : dataset, layout, {
    onFrame: controller.receiveFrame,
    ...(opening === null ? {} : { viewport: opening }),
  });
  const fields = useFields(view.opened?.tableSchema ?? null, onFieldsChange);
  useEffect(() => {
    controller.setHandle(view.handle);
  }, [controller, view.handle]);
  useEffect(() => {
    const measureMenus = props.measureMenu !== undefined;
    const drill = props.onDrill ?? null;
    controller.setInputs({
      change: fromEngine,
      drill,
      fields,
      layout: view.layout,
      maxHeight: height === "auto" ? Math.min(maxHeight, mostAutoHeight) : null,
      measureMenus,
      rowKey: rowKeyOf(props),
      rowSelection: rowSelectionOf(props),
    });
  });
  return { change, controller, fields, snapshot, view, editable: editable(view.layout) };
}

/** The error the grid shows in place of its rows, which `onError` hears of. */
function useShownError(
  snapshot: GridSnapshot,
  view: View,
  onError: GridProps["onError"],
): string | null {
  // A layout the check refuses is said in the check's own `ERROR` line, which names the field and the fix.
  const error = snapshot.problem ?? view.error;
  useErrorReport(error, onError);
  return error;
}

/** The grid inside its maximizing frame: `root` is its element, which `maximizing` makes fill the window. */
type GridFrameProps = GridProps & MaximizeFrame;

function GridFrameBody({
  props,
  state,
  groupPanel,
  onExport,
}: {
  readonly props: GridFrameProps;
  readonly state: GridState;
  readonly groupPanel: RefObject<HTMLElement | null>;
  readonly onExport: (format: ExportFormat) => void;
}): ReactNode {
  const { controller, snapshot, view, fields, change } = state;
  const id = useId();
  const error = useShownError(snapshot, view, props.onError);
  return (
    <GridBody
      id={id}
      controller={controller}
      snapshot={snapshot}
      label={props.label ?? props.dataset.name}
      error={error}
      layout={state.editable}
      fields={fields}
      handle={view.handle}
      onChange={change}
      measureMenu={props.measureMenu}
      groupPanel={groupPanel}
      events={props}
      onExport={onExport}
    />
  );
}

/** The grid's element, its chrome, its canvas and its status bar. */
function GridFrame(props: GridFrameProps): ReactNode {
  const { dataset, ref, toolbar, height = "fill", root, maximizing } = props;
  const state = useGrid(props);
  const { snapshot, view } = state;
  const search = useRef<HTMLInputElement>(null);
  const groupPanel = useRef<HTMLElement>(null);
  const onExport = useHandles(state, { ref, searchBox: search });
  const { attributes } = useParallaxTheme();
  return (
    <div
      {...attributes}
      {...maximizing.props}
      ref={root}
      data-slot="grid"
      data-height={height}
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border bg-card text-sm text-card-foreground data-maximized:fixed data-maximized:inset-4 data-maximized:z-50 data-maximized:h-auto data-maximized:shadow-md data-[height=auto]:h-auto"
    >
      <GridChrome
        layout={state.editable}
        fields={state.fields}
        snapshot={snapshot}
        change={state.change}
        toolbar={toolbar}
        batchActions={props.batchActions}
        onExport={onExport}
        refs={{ groupPanel, search }}
      />
      <GridFrameBody props={props} state={state} groupPanel={groupPanel} onExport={onExport} />
      <StatusBar
        dataset={dataset}
        viewRows={snapshot.totalRows}
        sourceAsOf={snapshot.sourceAsOf}
        asOf={props.asOf}
        status={view.table}
        message={snapshot.message}
        selectedRows={snapshot.selectedRows}
        reading={snapshot.reading}
        staleAfter={props.staleAfter}
      />
    </div>
  );
}

/** A data grid and pivot table on a canvas, which can fill the window: a grid of `height` `auto` fills it too.
 * @use For many rows the user groups, filters, pivots and exports. For a few hundred with links, use DataTable.
 * @see ParallaxProvider, useDataset, Pivot, Chart, LayoutInput, encodeLayout, DataTable */
function Grid<TRow extends AnyRow = AnyRow>(props: GridProps<TRow>): ReactNode;
function Grid(props: GridProps): ReactNode {
  return (
    <Maximizable label={props.label ?? props.dataset.name}>
      {({ root, maximizing }) => (
        <GridFrame
          {...props}
          height={maximizing.state.maximized ? "fill" : props.height}
          root={root}
          maximizing={maximizing}
        />
      )}
    </Maximizable>
  );
}

export { Grid };
export type { GridProps, GridState };
