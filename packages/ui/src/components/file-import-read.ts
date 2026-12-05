/* How FileImport reads a file it takes: a CSV with parseCsv, and an Excel workbook with readWorkbook, from
 * `@basis/ui/utils`. A workbook's sheet is the one the app names, or else the first visible worksheet that holds the
 * schema's columns. Only that sheet is unzipped and checked before the preview shows, and the sheets before it that
 * could not be imported: a workbook with a tab for each month would otherwise be read whole for one month. The preview
 * offers the visible worksheets from that one on, from the workbook's list of sheets, and reads and checks another
 * when the user chooses it, once. A hidden sheet, which usually holds a template's lists, is read only when the app
 * names it or the workbook has no other.
 *
 * The workbook reader, with its unzipping and XML, loads only when a workbook is chosen, as a chunk of its own, so an
 * app that imports CSV never fetches it. */

import type { z } from "zod";

import { parseCsv } from "#utils/parse-csv.ts";
import type { Workbook, WorkbookSheet } from "#utils/read-workbook.ts";

import { decodeText, fileRefusal, importFormat, workbookRefusal } from "./file-import-file.ts";
import { checkRecords } from "./file-import-rows.ts";
import type {
  ImportCheck,
  ImportOptions,
  ImportReading,
  ImportSchema,
} from "./file-import-rows.ts";

/** Reads and checks one of a workbook's sheets, by name; a CSV's check is its own. */
type SheetCheck<TRow> = (sheet: string) => Promise<ImportReading<TRow>>;

/** A file read and checked, and, for a workbook, how to check another of its sheets, which the user may choose. */
type FileReading<TRow> =
  | {
      readonly ok: true;
      readonly check: ImportCheck<TRow>;
      readonly checkOf: SheetCheck<TRow>;
    }
  | { readonly ok: false; readonly reason: string };

/** The sheets to try, in the order of their tabs: the one the app names, or the visible worksheets. */
function candidates(workbook: Workbook, named: string | undefined): readonly WorkbookSheet[] {
  const worksheets = workbook.sheets.filter((sheet) => sheet.worksheet);
  if (named !== undefined) {
    const wanted = named.trim().toLocaleLowerCase("en-US");
    return worksheets.filter((sheet) => sheet.name.trim().toLocaleLowerCase("en-US") === wanted);
  }
  const visible = worksheets.filter((sheet) => !sheet.hidden);
  return visible.length === 0 ? worksheets : visible;
}

/** A sheet read and checked against the schema, or why it cannot be imported. */
async function checkSheet<TSchema extends ImportSchema>(
  workbook: Workbook,
  { fileName, sheet }: { readonly fileName: string; readonly sheet: string },
  options: ImportOptions<TSchema>,
): Promise<ImportReading<z.output<TSchema>>> {
  const reading = await workbook.readSheet(sheet);
  if (!reading.ok) {
    return { ok: false, reason: workbookRefusal(fileName, reading.reason) };
  }
  return checkRecords({ fileName, sheet }, reading.records, options);
}

/** Why no sheet could be imported: the one sheet's reason, or each sheet's. */
function noSheetReason(fileName: string, reasons: readonly string[]): string {
  return reasons.length === 1
    ? (reasons[0] ?? "")
    : `None of the sheets in ${fileName} can be imported. ${reasons.join(" ")}`;
}

/** The check of each sheet, made when it is first asked for and kept, so a sheet chosen again is not read again. */
function sheetChecker<TSchema extends ImportSchema>(
  workbook: Workbook,
  fileName: string,
  options: ImportOptions<TSchema>,
): SheetCheck<z.output<TSchema>> {
  const checks = new Map<string, Promise<ImportReading<z.output<TSchema>>>>();
  return async (sheet) => {
    const kept = checks.get(sheet) ?? checkSheet(workbook, { fileName, sheet }, options);
    checks.set(sheet, kept);
    return kept;
  };
}

/** The first of the sheets, in the order of their tabs, that can be imported, with the sheets after it, or each
 * one's reason. One at a time, so the sheets after the first that can be imported are not read. */
async function firstImportable<TRow>(
  sheets: readonly string[],
  checkOf: SheetCheck<TRow>,
  reasons: readonly string[] = [],
): Promise<
  | { readonly check: ImportCheck<TRow>; readonly after: readonly string[] }
  | { readonly check?: undefined; readonly reasons: readonly string[] }
> {
  const [sheet, ...after] = sheets;
  if (sheet === undefined) {
    return { reasons };
  }
  const reading = await checkOf(sheet);
  return reading.ok
    ? { after, check: reading.check }
    : firstImportable(after, checkOf, [...reasons, reading.reason]);
}

/** The first of the sheets tried that can be imported, offering the sheets after it, or why none can. */
async function previewedSheet<TRow>(
  fileName: string,
  tried: readonly WorkbookSheet[],
  checkOf: SheetCheck<TRow>,
): Promise<FileReading<TRow>> {
  const first = await firstImportable(
    tried.map((sheet) => sheet.name),
    checkOf,
  );
  if (first.check === undefined) {
    return { ok: false, reason: noSheetReason(fileName, first.reasons) };
  }
  const sheets = [first.check.sheet ?? "", ...first.after];
  return { check: { ...first.check, sheets }, checkOf, ok: true };
}

/** Why a workbook has no sheet to try: none of the name the app gives, or no worksheet at all. */
function noCandidateReason(
  fileName: string,
  workbook: Workbook,
  named: string | undefined,
): string {
  const names = workbook.sheets.map((sheet) => sheet.name).join(", ");
  const wanted = named === undefined ? "worksheet" : `sheet named ${named}`;
  return `${fileName} has no ${wanted}. Its sheets are ${names}.`;
}

/** A workbook's rows, from the sheet chosen, checked against the schema, or why none can be imported. */
async function readWorkbookFile<TSchema extends ImportSchema>(
  file: File,
  options: ImportOptions<TSchema>,
): Promise<FileReading<z.output<TSchema>>> {
  const { readWorkbook } = await import("#utils/read-workbook.ts");
  const reading = await readWorkbook(await file.arrayBuffer());
  if (!reading.ok) {
    return { ok: false, reason: workbookRefusal(file.name, reading.reason) };
  }
  const { workbook } = reading;
  const tried = candidates(workbook, options.sheet);
  if (tried.length === 0) {
    return { ok: false, reason: noCandidateReason(file.name, workbook, options.sheet) };
  }
  return previewedSheet(file.name, tried, sheetChecker(workbook, file.name, options));
}

/** A CSV's rows checked against the schema, or why it is refused. */
async function readCsvFile<TSchema extends ImportSchema>(
  file: File,
  options: ImportOptions<TSchema>,
): Promise<FileReading<z.output<TSchema>>> {
  const reading = parseCsv(decodeText(await file.arrayBuffer()));
  if (!reading.ok) {
    return { ok: false, reason: `${file.name} is not valid CSV. ${reading.reason}` };
  }
  const checked = checkRecords(file.name, reading.records, options);
  return checked.ok ? { ...checked, checkOf: async () => Promise.resolve(checked) } : checked;
}

/** Reads a file and checks its rows, or says why it is refused. */
async function readImport<TSchema extends ImportSchema>(
  file: File,
  options: ImportOptions<TSchema>,
): Promise<FileReading<z.output<TSchema>>> {
  const refusal = fileRefusal(file, options.maxBytes);
  if (refusal !== undefined) {
    return { ok: false, reason: refusal };
  }
  return importFormat(file) === "workbook"
    ? readWorkbookFile(file, options)
    : readCsvFile(file, options);
}

export { readImport };
export type { FileReading, SheetCheck };
