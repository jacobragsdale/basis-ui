/* Unit tests covering the desktop UX refinements: amount bounds & currency/NBSP parsing, shorthand date entry,
 * DateTime showZone, two-key shortcut chords & reserved browser warnings, Excel TSV paste & CSV formula warnings,
 * and FormField blur-gated error disclosure. */

import { describe, expect, test } from "vite-plus/test";
import { z } from "zod";

import { amountSchema } from "#components/amount-schema.ts";
import { readDate } from "#components/date-picking.ts";
import { dateTimeShown } from "#components/date-time-text.ts";
import { readPastedImport } from "#components/file-import-read.ts";
import { parseSequence, reservedBrowserWarning, sequenceText } from "#components/shortcut-keys.ts";
import { amountSuffixes, parSuffixes, parseAmount, rateSuffixes } from "#format/parse.ts";

describe("parseAmount currency and NBSP normalization", () => {
  test("strips leading currency symbols and NBSP separators on amounts and par", () => {
    expect(parseAmount("$5,000,000", amountSuffixes)).toStrictEqual({ ok: true, value: 5_000_000 });
    expect(parseAmount("€1\u00A0250\u00A0000", amountSuffixes)).toStrictEqual({
      ok: true,
      value: 1_250_000,
    });
    expect(parseAmount("-$ 2.5m", amountSuffixes)).toStrictEqual({ ok: true, value: -2_500_000 });
    expect(parseAmount("$5m", parSuffixes)).toStrictEqual({ ok: true, value: 5000 });
    expect(parseAmount("$5mm", parSuffixes)).toStrictEqual({ ok: true, value: 5_000_000 });
  });

  test("rejects currency symbols on rate fields", () => {
    expect(parseAmount("$25bps", rateSuffixes).ok).toBe(false);
  });
});

describe("amountSchema bounds", () => {
  const schema = amountSchema(amountSuffixes, { max: 100_000, min: 1000, tick: 1000 });

  test("accepts values within min/max on the tick grid", () => {
    expect(schema.safeParse("5k").data).toBe(5000);
    expect(schema.safeParse(1000).data).toBe(1000);
  });

  test("rejects values below min, above max, or off tick", () => {
    expect(schema.safeParse(500).success).toBe(false);
    expect(schema.safeParse(200_000).success).toBe(false);
    expect(schema.safeParse(1500).success).toBe(false);
  });
});

describe("readDate shorthand entry", () => {
  // Thursday
  const today = Temporal.PlainDate.from("2026-11-05");

  test("reads t, today, t+N, t-N, short M/D, and tenors", () => {
    expect(readDate("t", { today })).toStrictEqual({ ok: true, value: today });
    expect(readDate("today", { today })).toStrictEqual({ ok: true, value: today });
    expect(readDate("t+2", { today })).toStrictEqual({
      ok: true,
      // Skips weekend
      value: Temporal.PlainDate.from("2026-11-09"),
    });
    expect(readDate("t-1", { today })).toStrictEqual({
      ok: true,
      value: Temporal.PlainDate.from("2026-11-04"),
    });
    expect(readDate("11/6", { today })).toStrictEqual({
      ok: true,
      value: Temporal.PlainDate.from("2026-11-06"),
    });
    expect(readDate("3M", { today })).toStrictEqual({
      ok: true,
      value: Temporal.PlainDate.from("2027-02-05"),
    });
  });
});

describe("DateTime showZone", () => {
  test("appends short zone when showZone is true", () => {
    const shown = dateTimeShown("2026-11-06T14:30:00Z", { showZone: true });
    expect(shown.text).toMatch(/ET$/u);
    const utc = dateTimeShown("2026-11-06T14:30:00Z", { showZone: true, zone: "UTC" });
    expect(utc.text).toMatch(/UTC$/u);
  });
});

describe("shortcut chords and browser-reserved warnings", () => {
  test("parses two-key chords and normalizes them", () => {
    const reading = parseSequence("G B");
    expect(reading.ok).toBe(true);
    if (reading.ok) {
      expect(sequenceText(reading.sequence)).toBe("g b");
      expect(reservedBrowserWarning(reading.sequence)).toBeUndefined();
    }
  });

  test("warns on Windows Chrome/Edge browser-reserved combos", () => {
    const reading = parseSequence("mod+w");
    expect(reading.ok).toBe(true);
    if (reading.ok) {
      expect(reservedBrowserWarning(reading.sequence)).toContain("browser-reserved");
    }
  });
});

describe("FileImport TSV paste and CSV formula guard", () => {
  const rowSchema = z.object({
    cusip: z.string(),
    par: amountSchema(amountSuffixes),
  });
  const options = {
    headers: undefined,
    maxBytes: 1_000_000,
    maxRows: 100,
    schema: rowSchema,
  };

  test("parses tab-separated clipboard text from Excel", () => {
    const reading = readPastedImport("cusip\tpar\n912828C57\t5m\n037833100\t2m", options);
    expect(reading.ok).toBe(true);
    if (reading.ok) {
      expect(reading.check.valid).toStrictEqual([
        { cusip: "912828C57", par: 5_000_000 },
        { cusip: "037833100", par: 2_000_000 },
      ]);
    }
  });

  test("flags spreadsheet formula prefixes on inbound CSV/TSV cells while allowing signed numbers", () => {
    const reading = readPastedImport("cusip\tpar\n=CMD()\t+5000\n912828C57\t+2500", options);
    expect(reading.ok).toBe(true);
    if (reading.ok) {
      expect(reading.check.valid).toStrictEqual([{ cusip: "912828C57", par: 2500 }]);
      expect(reading.check.rows[0]?.problems["cusip"]).toContain("formula");
    }
  });
});
