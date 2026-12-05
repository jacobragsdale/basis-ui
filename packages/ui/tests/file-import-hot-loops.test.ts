// @vitest-environment happy-dom
/* The loops a 10,000-row import or export runs for every cell: a cell's attributes read in one pass, a CSV's fields by
 * their characters' codes, an archive's entries read through a view of its bytes rather than a copy, and an export's
 * records handed to its Blob one by one rather than joined into one string first. */

import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import { exportRows } from "#components/data-table-export.ts";
import { workbookFile } from "#testing/workbook-file.ts";
import { parseCsv } from "#utils/parse-csv.ts";
import { readWorkbook } from "#utils/read-workbook.ts";
import { attributeValues } from "#utils/xml-attributes.ts";
import { scanXml } from "#utils/xml-scan.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("a cell's attributes", () => {
  test("are read in one pass by their local names, a name inside another's value never taken for one", () => {
    const tag = scanXml(`<x:c x:r="B7" t='s' note="s=&quot;9&quot; r='A1'" s="12"/>`).next();
    const read = tag === undefined ? undefined : attributeValues(tag, ["r", "s", "t", "z"]);
    expect(read === undefined ? [] : Object.entries(read)).toStrictEqual([
      ["r", "B7"],
      ["t", "s"],
      ["s", "12"],
    ]);
  });
});

describe("a CSV's fields", () => {
  test("are read by character, past text outside the Basic Multilingual Plane and lone CRs", () => {
    expect(parseCsv('😀a,"b\r\nc"\rd,\r\n,e\n')).toStrictEqual({
      ok: true,
      records: [
        { fields: ["😀a", "b\r\nc"], line: 1 },
        { fields: ["d", ""], line: 3 },
        { fields: ["", "e"], line: 4 },
      ],
    });
    expect(parseCsv('a,b"c')).toMatchObject({ line: 1, ok: false });
  });
});

describe("an archive's entries", () => {
  test("read from a view of bytes that start part way into their buffer", async () => {
    const file = await workbookFile({ Positions: [["CUSIP"], ["037833100"]] });
    const bytes = new Uint8Array(await file.arrayBuffer());
    const buffer = new Uint8Array(bytes.byteLength + 11);
    buffer.set(bytes, 7);
    const reading = await readWorkbook(buffer.subarray(7, 7 + bytes.byteLength));
    const sheet = reading.ok ? await reading.workbook.readSheet("Positions") : undefined;
    expect(sheet).toStrictEqual({
      ok: true,
      records: [
        { fields: ["CUSIP"], line: 1 },
        { fields: ["037833100"], line: 2 },
      ],
    });
  });
});

describe("an export's file", () => {
  test("takes each record as a part of its Blob, the text never joined whole", async () => {
    const saved: Blob[] = [];
    vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
      saved.push(blob instanceof Blob ? blob : new Blob());
      return "blob:export";
    });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockReturnValue();
    const made = vi.spyOn(globalThis, "Blob");
    const rows = ["a", "b", "c"];
    exportRows("Rows", rows, [{ header: "Name", id: "name", value: (row: string): string => row }]);
    expect(made.mock.calls[0]?.[0]).toHaveLength(1 + 1 + rows.length);
    await expect(saved[0]?.text()).resolves.toBe("﻿Name\r\na\r\nb\r\nc\r\n");
  });
});
