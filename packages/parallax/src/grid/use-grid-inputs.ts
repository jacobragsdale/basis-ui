/* The dataset's columns a grid reads, and what a grid's controller takes from its props and its view, handed to it again only when one of them changes: a
 * render for a frame, a hover or a scroll hands it nothing. */

import { useEffect, useMemo } from "react";

import type { Layout } from "#layout/layout.ts";

import type { GridController } from "./controller.ts";
import { readFields } from "./fields.ts";
import type { SourceField } from "./fields.ts";
import { rowSelectionOf } from "./types.ts";
import type { DrillRequest, GridRowSelection } from "./types.ts";

/** The props the controller's inputs come from. */
type InputProps = GridRowSelection & {
  readonly measureMenu?: unknown;
  readonly onDrill?: ((request: DrillRequest) => void) | undefined;
};

/** What the grid's hook has worked out for the controller. */
interface Worked {
  readonly change: (layout: Layout) => void;
  readonly fields: readonly SourceField[];
  readonly layout: Layout | null;
  readonly maxHeight: number | null;
}

/** Keeps `controller`'s inputs current. */
function useGridInputs(controller: GridController, props: InputProps, worked: Worked): void {
  const { onRowsChange, onSelectionChange, rowKey, selectable, selected } = props;
  const rowSelection = useMemo(
    () => rowSelectionOf({ onRowsChange, onSelectionChange, rowKey, selectable, selected }),
    [onRowsChange, onSelectionChange, rowKey, selectable, selected],
  );
  const [measureMenus, drill] = [props.measureMenu !== undefined, props.onDrill ?? null];
  const { change, fields, layout, maxHeight } = worked;
  useEffect(() => {
    controller.setInputs({
      change,
      drill,
      fields,
      layout,
      maxHeight,
      measureMenus,
      rowKey: rowKey ?? null,
      rowSelection,
    });
  }, [change, controller, drill, fields, layout, maxHeight, measureMenus, rowKey, rowSelection]);
}

/** The dataset's columns, from the schema the view opened with, which `onFieldsChange` hears of when they change. */
function useFields(
  schema: Uint8Array | null,
  onFieldsChange: ((fields: readonly SourceField[]) => void) | undefined,
): readonly SourceField[] {
  const fields = useMemo(() => readFields(schema ?? new Uint8Array()), [schema]);
  useEffect(() => {
    onFieldsChange?.(fields);
  }, [fields, onFieldsChange]);
  return fields;
}

export { useFields, useGridInputs };
