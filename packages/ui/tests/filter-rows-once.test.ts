/* filterRows makes each active filter's test once, not once a row: a text filter's lowered text, a filter of several
 * choices' set. A time's text is handed to `Temporal.Instant.from` only when it ends with an offset, so a column of
 * wall-clock times throws nothing; and a zone the platform does not know is found so once, not once a cell. */

import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { dateTimeShown, shownDate } from "#components/date-time-text.ts";
import { defineFilters } from "#components/filter-definitions.ts";
import { filterRows } from "#components/filter-rows.ts";

const counted = vi.hoisted(() => ({ chosen: 0 }));

vi.mock(import("#components/filter-definitions.ts"), async (importOriginal) => {
  const original = await importOriginal();
  const chosenOf: typeof original.chosenOf = (value) => {
    counted.chosen += 1;
    return original.chosenOf(value);
  };
  return { ...original, chosenOf };
});

beforeEach(() => {
  counted.chosen = 0;
});

afterEach(() => {
  vi.restoreAllMocks();
});

interface Trade {
  readonly desk: string;
  readonly issuer: string;
  readonly traded: string;
}

const filters = defineFilters({
  desks: { kind: "multiChoice", label: "Desks", options: ["UST", "Agency", "Credit"] },
  issuer: { kind: "text", label: "Issuer" },
  traded: { kind: "dateRange", label: "Traded" },
});

const desks = ["UST", "Agency", "Credit"];
const trades: Trade[] = Array.from({ length: 300 }, (_unused, index) => ({
  desk: desks[index % desks.length] ?? "UST",
  issuer: index % 2 === 0 ? "US Treasury" : "Fannie Mae",
  traded: `2026-11-${String((index % 28) + 1).padStart(2, "0")}T09:30:00`,
}));

const fields = {
  desks: (trade: Trade): string => trade.desk,
  issuer: (trade: Trade): string => trade.issuer,
  traded: (trade: Trade): string => trade.traded,
};

describe("filterRows", () => {
  test("makes each active filter's test once for all the rows", () => {
    const lowered = vi.spyOn(String.prototype, "toLowerCase");
    const kept = filterRows(trades, {
      fields,
      filters,
      values: {
        desks: ["UST", "Credit"],
        issuer: "TREASURY",
        traded: { end: "2026-11-14", start: "2026-11-01" },
      },
    });
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.every((trade) => trade.desk !== "Agency" && trade.issuer === "US Treasury")).toBe(
      true,
    );
    expect(counted.chosen).toBe(1);
    // The filter's text once, and the issuer of each row the desks filter, first, kept.
    const pastDesks = trades.filter((trade) => trade.desk !== "Agency").length;
    expect(lowered).toHaveBeenCalledTimes(1 + pastDesks);
  });

  test("tries no wall-clock time as an instant", () => {
    const instant = vi.spyOn(Temporal.Instant, "from");
    expect(shownDate("2026-11-06T09:30:00")?.toString()).toBe("2026-11-06");
    expect(shownDate("2026-11-06T09:30:00[America/New_York]")?.toString()).toBe("2026-11-06");
    expect(instant).not.toHaveBeenCalled();
    expect(shownDate("2026-11-10T01:30:00Z")?.toString()).toBe("2026-11-09");
    expect(shownDate("2026-11-10T01:30:00+0000")?.toString()).toBe("2026-11-09");
    expect(shownDate("2026-11")).toBeUndefined();
    expect(instant).toHaveBeenCalledTimes(3);
  });
});

describe("a zone the platform does not know", () => {
  test("is found so once, however many times show in it", () => {
    const made = vi.spyOn(Intl, "DateTimeFormat");
    const first = dateTimeShown("2026-11-06T14:30:00Z", { zone: "Mars/Olympus_Mons" });
    const second = dateTimeShown("2026-11-07T14:30:00Z", { zone: "Mars/Olympus_Mons" });
    expect(second.title).toBe(first.title);
    expect(first.title).toContain("Unknown time zone Mars/Olympus_Mons");
    expect(made).toHaveBeenCalledOnce();
  });
});
