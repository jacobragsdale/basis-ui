/* A workbook with a tab for each month is not read whole for one month: FileImport unzips and checks the sheet it
 * previews, and the sheets before it that could not be imported, and reads another only when the user chooses it,
 * once however often it is chosen. */

import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { z } from "zod";

import { readImport } from "#components/file-import-read.ts";
import { workbookFile } from "#testing/workbook-file.ts";

const checked = vi.hoisted(() => ({ sheets: [] as string[] }));

vi.mock(import("#components/file-import-rows.ts"), async (importOriginal) => {
  const original = await importOriginal();
  const checkRecords: typeof original.checkRecords = (source, records, options) => {
    checked.sheets.push(typeof source === "string" ? source : source.sheet);
    return original.checkRecords(source, records, options);
  };
  return { ...original, checkRecords };
});

const options = {
  headers: { cusip: "CUSIP", par: "Par" },
  maxBytes: 1024 * 1024,
  maxRows: 10,
  schema: z.object({ cusip: z.string(), par: z.coerce.number() }),
} as const;

const month = [
  ["CUSIP", "Par"],
  ["037833100", 1_000_000],
];

beforeEach(() => {
  checked.sheets = [];
});

describe("a workbook's sheets", () => {
  test("are read one at a time, up to the first that can be imported, and others when chosen, once", async () => {
    const file = await workbookFile({
      Notes: [["Read me"]],
      October: month,
      November: month,
      December: month,
    });
    const reading = await readImport(file, options);
    expect(reading.ok && reading.check.sheets).toStrictEqual(["October", "November", "December"]);
    expect(checked.sheets).toStrictEqual(["Notes", "October"]);
    if (reading.ok) {
      await reading.checkOf("December");
      await reading.checkOf("December");
      await reading.checkOf("October");
    }
    expect(checked.sheets).toStrictEqual(["Notes", "October", "December"]);
  });
});
