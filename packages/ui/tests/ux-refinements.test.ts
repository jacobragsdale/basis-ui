import { describe, expect, test } from "vite-plus/test";

import { amountSchema } from "#components/amount-schema.ts";
import { dateTimeShown } from "#components/date-time-text.ts";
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

  test("enforces amountSchema bounds", () => {
    const bounded = amountSchema(rateSuffixes, { max: 0.25, min: 0 });
    expect(bounded.safeParse("5%").success).toBe(true);
    expect(bounded.safeParse("-1%").success).toBe(false);
    expect(bounded.safeParse("30%").success).toBe(false);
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
