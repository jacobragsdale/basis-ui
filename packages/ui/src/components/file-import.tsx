/* FileImport: a drop zone and a file button for a CSV file or an Excel workbook, which it reads in the browser, maps to
 * the app's Zod schema by its header row, checks row by row, and previews, with each refused cell marked and its
 * reason, before the user confirms and the app receives only the valid rows, typed by the schema:
 *
 *   const positionRow = z.object({
 *     cusip: cusipSchema(),
 *     par: amountSchema(parSuffixes),
 *     book: z.enum(["Rates", "Credit"]).optional(),
 *   });
 *
 *   <FileImport
 *     schema={positionRow}
 *     headers={{ par: ["Par", "Par amount"] }}
 *     onImport={async (rows) => {
 *       setRefused((await eachLimited(rows, 1, book)).filter((result) => !result.ok));
 *     }}
 *   />
 *
 * An API that takes a row a request gets them one at a time through `eachLimited`, which keeps each row's refusal for
 * the page to show rather than rejecting, since a rejection keeps the preview for a second try that would book the
 * booked rows again.
 *
 * A workbook's sheet is the one `sheet` names, or the first visible one that holds the schema's columns, and the
 * preview chooses among them when several do. It refuses, with the reason and what to do, an Excel 97-2003 or binary
 * workbook or an OpenDocument spreadsheet (save it as .xlsx), a password-protected workbook, any other file, one over
 * its size limit, one with more rows than its row limit, and one without a column the schema needs.
 * file-import-read.ts reads the file, file-import-rows.ts checks it, and file-import-stage.tsx draws each stage.
 *
 * One element holds every stage, and the focus follows the stage, since the button pressed goes with the stage it was
 * in: to the preview's summary, a status line, as the preview opens, and to "Choose a file" on the way back. */

import { useEffect, useRef } from "react";
import type { ReactElement, RefObject } from "react";
import type { z } from "zod";

import { sizeText } from "./file-import-file.ts";
import { displayHeader } from "./file-import-rows.ts";
import type { ImportHeaders, ImportSchema } from "./file-import-rows.ts";
import { Stage } from "./file-import-stage.tsx";
import { defaultMaxBytes, defaultMaxRows, rowsText, useFileImport } from "./file-import-state.ts";
import type { ImportStage } from "./file-import-state.ts";

interface FileImportProps<TSchema extends ImportSchema> {
  /** What a row must be: an object whose keys are the file's columns. Its fields read text, as a CSV's cells are and
   * a workbook's are given (a number as Excel shows it, a date as ISO 8601, a boolean as TRUE or FALSE), such as
   * `z.coerce.number()`, `amountSchema(parSuffixes)` or `z.enum([...])`, and a boolean with `z.stringbool()`, never
   * `z.coerce.boolean()`, which reads any text but an empty cell, FALSE included, as true. An empty cell is a missing
   * value, which an optional field takes. The preview shows under a cell what will be sent where the schema reads it
   * as something its text does not say, such as `5M` par as 5,000. */
  readonly schema: TSchema;
  /** The header, or headers, a key's column goes by in a file, when not the key itself; the first heads the preview. */
  readonly headers?: ImportHeaders<TSchema> | undefined;
  /** Receives the valid rows, typed by the schema, when the user confirms. While a promise it returns is pending the
   * button waits; if it rejects, its error shows and the preview stays. */
  readonly onImport: (rows: readonly z.output<TSchema>[]) => Promise<void> | void;
  /** The largest file it reads, in bytes; 5 MB unless set. */
  readonly maxBytes?: number | undefined;
  /** The most rows a file may hold under its header; 10,000 unless set. */
  readonly maxRows?: number | undefined;
  /** The drop zone's title; "Drop a CSV or Excel file here" unless set. */
  readonly title?: string | undefined;
  /** The workbook's sheet to import, by name, ignoring case; unless set, the first visible sheet that holds the
   * schema's columns, and the user may choose another that does. A CSV has no sheets. */
  readonly sheet?: string | undefined;
  /** Whether valid rows may be imported when other rows have problems; `true` by default. Set `false` for all-or-nothing
   * batches such as trade or allocation uploads. */
  readonly allowPartial?: boolean | undefined;
}

/** The import's limits, as the drop zone states them before a file is chosen. */
function limitsText(maxBytes: number, maxRows: number): string {
  return `A CSV file or an Excel workbook (.xlsx) with a header row, up to ${sizeText(maxBytes)} and ${rowsText(maxRows)}.`;
}

/** Where the focus goes as the import enters a stage: the preview's summary, or the drop zone's "Choose a file". */
const focusTargets: Readonly<Record<ImportStage<unknown>["stage"], string | undefined>> = {
  choosing: '[data-slot="file-import-drop"] button',
  previewing: '[data-slot="file-import-summary"]',
  reading: undefined,
};

/** Moves the focus into the stage the import enters, since the button pressed went with the last; not as it mounts,
 * when the focus is the page's. */
function useStageFocus(
  stage: ImportStage<unknown>["stage"],
  holder: RefObject<HTMLDivElement | null>,
): void {
  const last = useRef(stage);
  useEffect(() => {
    if (last.current === stage) {
      return;
    }
    last.current = stage;
    const target = focusTargets[stage];
    if (target !== undefined) {
      holder.current?.querySelector<HTMLElement>(target)?.focus();
    }
  }, [stage, holder]);
}

/** A CSV or Excel import, checked against `schema`, that hands the app the valid rows once the user confirms.
 *
 * @use For rows the user has in a CSV file or an Excel workbook, checked against a schema before the app takes them. To
 * read a file in code, use parseCsv or readWorkbook from `@basis/ui/utils`.
 * @see amountSchema, parSuffixes, cusipSchema, eachLimited, parseCsv, readWorkbook, workbookFile
 *
 * @controls
 * - button "Choose a file": opens the browser's file chooser. A test uploads to the input instead:
 *   `await userEvent.upload(screen.getByLabelText("CSV or Excel file"), file)`, with `workbookFile` for Excel.
 * - status holding "{file}: {rows}, {valid} ready to import, {refused} with problems.": the preview's summary, as
 *   "trades.csv: 3 rows, 2 ready to import, 1 with problems."
 * - table "Rows in {file}": every row by its line in the CSV, or its row in a sheet; a refused cell's reason is in
 *   the cell after "Problem: ", which a screen reader says.
 * - switch "Only rows with problems": narrows the preview to the refused rows.
 * - combobox "Sheet": a workbook's sheet, when several hold the schema's columns.
 * - button "Import {validRows}": sends the valid rows to `onImport`: "Import 1 row", "Import 2 rows".
 * - button "Choose another file": goes back for another file.
 * - alert holding "The file was not imported": a file refused unread, with the reason.
 *
 * @example
 * ```tsx
 * import { FileImport, amountSchema, parSuffixes } from "@basis/ui";
 * import { z } from "zod";
 *
 * const positionRow = z.object({ cusip: z.string(), par: amountSchema(parSuffixes) });
 *
 * <FileImport
 *   schema={positionRow}
 *   headers={{ par: ["Par", "Par amount"] }}
 *   onImport={async () => {
 *     await Promise.resolve();
 *   }}
 * />;
 * ```
 */
function FileImport<TSchema extends ImportSchema>({
  schema,
  headers,
  onImport,
  maxBytes = defaultMaxBytes,
  maxRows = defaultMaxRows,
  title = "Drop a CSV or Excel file here",
  sheet,
  allowPartial = true,
}: FileImportProps<TSchema>): ReactElement {
  const { stage, read, readText, confirm, choose, chooseSheet } = useFileImport({
    headers,
    maxBytes,
    maxRows,
    onImport,
    schema,
    sheet,
  });
  const holder = useRef<HTMLDivElement>(null);
  useStageFocus(stage.stage, holder);
  return (
    <div ref={holder} data-slot="file-import" className="flex min-w-0 flex-col gap-3">
      <Stage
        stage={stage}
        headerOf={(key) => displayHeader(key, headers)}
        rowCap={maxRows}
        allowPartial={allowPartial}
        title={title}
        limits={limitsText(maxBytes, maxRows)}
        onRead={(file) => {
          read(file).catch(reportError);
        }}
        onReadText={readText}
        onConfirm={() => {
          confirm().catch(reportError);
        }}
        onChoose={choose}
        onSheet={chooseSheet}
      />
    </div>
  );
}

export { FileImport };
export type { FileImportProps };
