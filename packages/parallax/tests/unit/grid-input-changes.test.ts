/* What a render's layout changes for a grid: a change to a column's width, a pinned column, a rich cell or a rule
 * changes the layout but moves no rows, so a Shift range's keys on their way are kept; a sort or a filter moves them.
 * A render that gives the same layout object writes no JSON. */

import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import type { SourceField } from "#grid/fields.ts";
import { InputChanges, sameInputs } from "#grid/input-changes.ts";
import { rowSelectionOf } from "#grid/types.ts";
import type { GridInputs } from "#grid/types.ts";
import { parseLayout } from "#layout/layout.ts";
import type { Layout } from "#layout/layout.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

const fields: readonly SourceField[] = [{ kind: "float", name: "amount" }];

describe(InputChanges, () => {
  test("says the rows moved for a sort or a filter, and not for a width, a pin, a rich cell or a rule", () => {
    const changes = new InputChanges();
    const layout = parseLayout({ dataset: "trades" });
    expect(changes.take(layout, fields)).toStrictEqual({ changed: true, moved: true });
    const looks = [
      { column_widths: { amount: 120 } },
      { column_widths: { amount: 120 }, pinned: ["amount"] },
      { cells: { amount: { kind: "bar" } }, column_widths: { amount: 120 }, pinned: ["amount"] },
    ];
    for (const look of looks) {
      expect(changes.take(parseLayout({ dataset: "trades", ...look }), fields)).toStrictEqual({
        changed: true,
        moved: false,
      });
    }
    const sorted = parseLayout({
      dataset: "trades",
      sort: [{ column: "amount", descending: true }],
    });
    expect(changes.take(sorted, fields)).toStrictEqual({ changed: true, moved: true });
    expect(
      changes.take(parseLayout({ dataset: "trades", sort: sorted.sort }), fields),
    ).toStrictEqual({
      changed: false,
      moved: false,
    });
    expect(changes.take(sorted, [...fields])).toStrictEqual({ changed: true, moved: true });
  });

  test("writes no JSON for a render that gives the same layout and fields", () => {
    const changes = new InputChanges();
    const layout = parseLayout({ dataset: "trades" });
    changes.take(layout, fields);
    const stringify = vi.spyOn(JSON, "stringify");
    expect(changes.take(layout, fields)).toStrictEqual({ changed: false, moved: false });
    expect(stringify).not.toHaveBeenCalled();
  });
});

describe(sameInputs, () => {
  test("holds for the very same inputs, and not for one changed or new", () => {
    const layout = parseLayout({ dataset: "trades" });
    const inputs: GridInputs = {
      change: vi.fn<(next: Layout) => void>(),
      drill: null,
      fields,
      layout,
      maxHeight: null,
      measureMenus: false,
      rowKey: "id",
      rowSelection: rowSelectionOf({
        onRowsChange: undefined,
        onSelectionChange: undefined,
        rowKey: "id",
        selectable: true,
        selected: undefined,
      }),
    };
    expect(sameInputs(inputs, null)).toBe(false);
    expect(sameInputs({ ...inputs }, inputs)).toBe(true);
    expect(sameInputs({ ...inputs, maxHeight: 400 }, inputs)).toBe(false);
    expect(sameInputs({ ...inputs, layout: parseLayout({ dataset: "trades" }) }, inputs)).toBe(
      false,
    );
  });
});
