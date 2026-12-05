/* The formatters an app's numbers and times go through make each `Intl` object once: a currency's format for every
 * cell of a money column, a zone's formatter for every formatter made, and a locale's relative-time format for every
 * staleness line. Building one costs far more than a cell's text on a CPU-drawn Citrix desktop. */

import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import { moneyText } from "#components/num-text.ts";
import { relativeTime } from "#dates/index.ts";
import { createFormatter } from "#index.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the formatters' Intl objects", () => {
  test("a currency's format is made once, however many cells show it", () => {
    const made = vi.spyOn(Intl, "NumberFormat");
    expect(moneyText(1234.5, "CHF").text).toMatch(/^CHF\s1,234\.50$/u);
    expect(moneyText(99, "CHF").text).toMatch(/^CHF\s99\.00$/u);
    expect(moneyText(1, "NOPE").text).toBe(moneyText(2, "NOPE").text);
    const forCurrency = made.mock.calls.filter(([, options]) => options?.style === "currency");
    expect(forCurrency).toHaveLength(2);
  });

  test("a zone's formatter is made once, and UTC's never", () => {
    const made = vi.spyOn(Intl, "DateTimeFormat");
    createFormatter({ zone: "Asia/Tokyo" });
    createFormatter({ decimals: 3, zone: "Asia/Tokyo" });
    createFormatter({ zone: "UTC" });
    expect(made).toHaveBeenCalledOnce();
    expect(() => createFormatter({ zone: "Not/AZone" })).toThrow("Unknown time zone Not/AZone");
  });

  test("a locale's relative-time format is made once", () => {
    const made = vi.spyOn(Intl, "RelativeTimeFormat");
    const now = Temporal.Instant.from("2026-12-05T12:00:00Z");
    const then = Temporal.Instant.from("2026-12-05T11:55:00Z");
    expect(relativeTime(then, { locale: "en-GB", now })).toBe(
      relativeTime(then, { locale: "en-GB", now }),
    );
    expect(made).toHaveBeenCalledOnce();
  });
});
