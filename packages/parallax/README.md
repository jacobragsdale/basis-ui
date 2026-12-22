# @basis/ui/analytics

`Grid`, `Pivot` and `Chart` for tables too large for the page: a Rust engine, compiled to WebAssembly, that runs in a Web
Worker and draws on a canvas. The app loads each table as Arrow from its own API, and the engine sorts, filters, groups,
totals and exports it in the browser.

This guide says how to put them on a page. Each component's props and each layout field are described in their types: open
`node_modules/@basis/ui/analytics/index.d.mts`, or hover a name in an editor.

| To show                                      | Use                                          |
| -------------------------------------------- | -------------------------------------------- |
| A table the user sorts, filters and exports  | [`Grid`](#show-a-grid)                       |
| Groups and totals the user can rearrange     | [`Pivot`](#pivot-a-table)                    |
| A chart of a table, or of rows the page has  | [`Chart`](#draw-a-chart)                     |
| A few hundred rows, with links or controls   | `Table` from `@basis/ui`                     |
| Your own drawing of a view's rows            | [`useView`](#read-a-views-rows-yourself)     |

A table may hold 500 MB of Arrow and 10,000,000 rows, whichever it reaches first. 500 MB is about 1,000,000 rows of 40
columns.

## Set up

1. Import the styles after `@basis/ui`'s, in `src/styles.css`. Page tests import that file too: a grid without its styles
   shows an `ERROR` line in place of its rows.

   ```css
   @import "@basis/ui/styles.css";
   @import "@basis/ui/analytics/styles.css";
   ```

2. Put `ParallaxProvider` around the pages that use it, in a lazy route, so that only they download the engine, about
   1 MB compressed. `prewarm` starts it as the route opens rather than with the first table.

   ```tsx
   import { ParallaxProvider } from "@basis/ui/analytics";
   import type { ReactNode } from "react";

   export function AnalyticsLayout({ children }: { readonly children: ReactNode }) {
     return <ParallaxProvider prewarm>{children}</ParallaxProvider>;
   }
   ```

3. Load each table with `useDataset`, in a hook of its own.

   ```tsx
   // src/data/positions.ts
   import { arrowResponse } from "@basis/ui";
   import { useDataset } from "@basis/ui/analytics";

   import { getPositionsUrl } from "#api/client.ts";

   /** A row of the table. */
   export interface Position {
     readonly position_id: string;
     readonly ticker: string;
     readonly fund: string;
     readonly asset_class: string;
     readonly long_short: string;
     readonly tenor_bucket: string | null;
     readonly quantity: number;
     readonly market_value_usd: number;
     readonly daily_pnl_usd: number;
     readonly dv01_usd: number;
     readonly duration: number | null;
     readonly ytm: number | null;
   }

   export function usePositions() {
     return useDataset<Position>(
       "positions",
       async (load) => arrowResponse(getPositionsUrl(), load),
       { primaryKey: "position_id" },
     );
   }
   ```

   - **Write the rows' type here.** The generated client has none, since the API's document describes an Arrow
     response only as bytes. A column a layout misspells is then a type error. A column the type has and the data
     does not is refused by name where a layout uses it.
   - **The name is the table's identity.** Components that use one name share one load, so a table that depends on a
     parameter puts it in the name: `` useDataset(`positions-${fund}`, …) ``.
   - **`arrowResponse` streams.** The first rows show while the rest arrive. Pass it `load` whole: the request then goes
     from the engine's worker, so the page still answers the user while a large table arrives, and ends once no component
     needs it. The user's token, retries and errors work as they do for any other call.
   - **`primaryKey`** lets a reload find the rows that changed wherever they are in the response. Without one, a reload
     compares the rows by their position, so one row added at the top changes every row after it.

### Serve the table from your API

The engine reads any Arrow IPC stream, but how the API writes it decides how soon the first rows show and how much there
is to download. In Python:

```python
import pyarrow as pa
import pyarrow.compute as pc

FIRST_ROWS = 2_048
BATCH_ROWS = 65_536


def arrow_bytes(table: pa.Table) -> memoryview:
    """The table as an Arrow stream: repeated text as codes, and a small first batch."""
    for index, field in enumerate(table.schema):
        if pa.types.is_string(field.type) or pa.types.is_large_string(field.type):
            column = table.column(index)
            if pc.count_distinct(column).as_py() < len(column) / 10:
                codes = column.dictionary_encode()
                table = table.set_column(index, field.with_type(codes.type), codes)
    table = table.unify_dictionaries()
    sink = pa.BufferOutputStream()
    with pa.ipc.new_stream(sink, table.schema) as writer:
        writer.write_table(table.slice(0, FIRST_ROWS))
        writer.write_table(table.slice(FIRST_ROWS), max_chunksize=BATCH_ROWS)
    return memoryview(sink.getvalue())
```

In FastAPI, return `Response(arrow_bytes(table), media_type="application/vnd.apache.arrow.stream")`.

- **Send a small first batch.** The engine shows no row of a batch until all of the batch has arrived.
- **Send repeated text as codes.** Funds, tickers and currencies are then sent once each rather than once a row. A
  million positions of 40 columns came to 333 MB rather than 460 MB.
- **Send a `Content-Length`,** as a response made from the whole buffer does. The engine then makes room for the table
  once, and the page can say how much of it has loaded.

## Show a grid

```tsx
import { Page } from "@basis/ui";
import { Grid } from "@basis/ui/analytics";
import type { LayoutFor } from "@basis/ui/analytics";
import { useState } from "react";

import { usePositions } from "#data/positions.ts";
import type { Position } from "#data/positions.ts";

export function PositionsPage() {
  const positions = usePositions();
  const [layout, setLayout] = useState<LayoutFor<Position>>({
    formats: { market_value_usd: { abbreviate: "millions", decimals: 1 } },
    pinned: ["ticker"],
    sort: [{ column: "market_value_usd", descending: true }],
    titles: { market_value_usd: "Market value" },
  });
  return (
    <Page title="Positions" layout="fill">
      <Grid dataset={positions} layout={layout} onLayoutChange={setLayout} />
    </Page>
  );
}
```

- **Height.** A grid fills its container, so the container needs a height: `Page` with `layout="fill"` gives one.
  `height="auto"` sizes the grid to its rows instead, up to `maxHeight`.
- **State.** With `layout` and `onLayoutChange` the page holds the layout. With `defaultLayout` the grid does.
- **Page filters.** `externalFilters` narrows the rows without showing chips or entering the layout the user edits.
- **Time.** The status bar shows how old the data is when the load says when its source was read, by `sourceAsOfMicros`.
  For data of a business date, pass `asOf="2026-11-06"`. `staleAfter` marks old data.
- **Toolbar.** `toolbar={false}` hides it, and `toolbar={{ export: false }}` hides a part. Export writes CSV,
  and the grid keeps scrolling meanwhile. If the data reloads before it is done, the export stops and asks to be retried.

### Draw cells and style them by value

```tsx
import type { LayoutFor } from "@basis/ui/analytics";

import type { Position } from "#data/positions.ts";

export const layout: LayoutFor<Position> = {
  cells: {
    daily_pnl_usd: { kind: "heat", scale: "diverging" },
    long_short: { kind: "badge", values: { Long: "positive", Short: "negative" } },
    market_value_usd: { kind: "bar" },
    ticker: { kind: "link" },
  },
  rules: {
    quantity: [{ when: { op: "gt", value: 50_000 }, format: { tone: "warning", bold: true } }],
  },
};
```

`onCellClick` takes a click on a cell, with `link` true on a link cell. `sparkline` draws the numbers in a text cell.

### Choose rows

`selectable` adds checkboxes, and `rowKey` names the column that identifies a row, different on every row. A whole number
there shows without thousands separators.

```tsx
import { Button } from "@basis/ui";
import { Grid } from "@basis/ui/analytics";
import type { RowsChosen } from "@basis/ui/analytics";
import { useState } from "react";

import { useClosePositions } from "#api/client.ts";
import { usePositions } from "#data/positions.ts";

export function ClosePositions() {
  const positions = usePositions();
  const close = useClosePositions();
  const [chosen, setChosen] = useState<RowsChosen>({ all: false, keys: [] });
  const send = (): void => {
    close.mutate({
      data:
        chosen.all && chosen.view !== undefined
          ? { except: chosen.keys, filters: chosen.view.filters, search: chosen.view.search }
          : { position_ids: chosen.keys },
    });
  };
  return (
    <Grid
      dataset={positions}
      rowKey="position_id"
      selectable
      onRowsChange={setChosen}
      batchActions={(count) => <Button onClick={send}>Close {count}</Button>}
    />
  );
}
```

The header's checkbox chooses every row of the view without listing them: `onRowsChange` then gives `all: true`, the
`view` the rows come from, and in `keys` the rows left out. Handle both cases, as above. `onSelectionChange` gives plain
keys instead, for tables under 1,000,000 rows. `selectable="single"` chooses the focused row, for a list beside its
detail.

## Pivot a table

```tsx
import { Page } from "@basis/ui";
import { Pivot } from "@basis/ui/analytics";
import type { LayoutFor } from "@basis/ui/analytics";

import { usePositions } from "#data/positions.ts";
import type { Position } from "#data/positions.ts";

const byFund: LayoutFor<Position> = {
  group_by: ["fund", "asset_class"],
  split_by: ["long_short"],
  measures: [
    { aggregate: "sum", column: "market_value_usd", title: "Market value" },
    { aggregate: "weighted_mean", column: "ytm", weight: "market_value_usd", title: "Yield" },
    { aggregate: "count_all", title: "Positions" },
  ],
  formats: { ytm: { percent: true } },
};

export function ExposurePage() {
  return (
    <Page title="Exposure" layout="fill">
      <Pivot dataset={usePositions()} defaultLayout={byFund} />
    </Page>
  );
}
```

- A measure's `title` is its header, its export's and a chart's legend. A column's goes in the layout's `titles`.
- `group_sort`, `having` and `top_n` name a measure by its place in `measures`: change them when you reorder it.
- Every measure but `count_all`, which counts rows, names its column.
- Groups open one level at a time. `expand_depth: 2` opens two from the start.
- `show_as` shows a share or a running total, such as `percent_of_parent`.
- `unit_column` names each row's currency or unit, so a total that would mix two says so instead of adding them.
- A double click on a value opens the rows behind it. To show them elsewhere, give a `Grid` the layout
  `drillLayout(layout, ["Atlas"])`.
- For a pivot the user can't rearrange, give the same layout to `Grid`.

## Draw a chart

A chart takes its parent's height, so give the parent one.

For rows the page already has, such as a query's:

```tsx
import { Chart } from "@basis/ui/analytics";

const curve = [
  { tenor: "2Y", yield: 0.0412 },
  { tenor: "10Y", yield: 0.0438 },
];

export function CurveCard() {
  return (
    <div className="h-80">
      <Chart
        rows={curve}
        kind="line"
        x="tenor"
        y="yield"
        settings={{ axis: "tenor" }}
        formats={{ yield: { percent: true } }}
        label="Treasury curve"
      />
    </div>
  );
}
```

Two rows with the same `x` in a bar chart, heatmap, pie or waterfall need `aggregate="sum"` or another aggregate. The
chart asks for it rather than add them silently.

For a dataset, the layout's `chart` says what to draw:

```tsx
import { Chart } from "@basis/ui/analytics";
import { useState } from "react";

import { usePositions } from "#data/positions.ts";

export function RiskCharts() {
  const positions = usePositions();
  const [bond, setBond] = useState<string | null>(null);
  return (
    <div className="grid h-96 grid-cols-2 gap-4">
      <Chart
        dataset={positions}
        layout={{
          group_by: ["tenor_bucket"],
          measures: [{ aggregate: "sum", column: "dv01_usd" }],
          orders: { tenor_bucket: "tenor" },
          chart: { kind: "bar" },
        }}
      />
      <Chart
        dataset={positions}
        layout={{
          chart: { kind: "scatter", x: "duration", y: ["ytm"], series: "asset_class", id: "ticker" },
        }}
        onSelect={(selection) => setBond(selection?.label ?? null)}
        label={bond === null ? "Yield by duration" : `Yield by duration, ${bond} chosen`}
      />
    </div>
  );
}
```

| Kind                                  | Draws                                                    | Give it                                        |
| ------------------------------------- | -------------------------------------------------------- | ---------------------------------------------- |
| `line`, `area`                        | Every row, reduced to the plot's pixels                  | `x`, `y`, `series`; `y_right` for a second axis |
| `scatter`                             | A dot for each row, or a density past 5,000 in view      | `x`, `y`; `size`, `id`, `tooltip`, `fit`       |
| `histogram`                           | How one column's values are spread                       | `x`                                            |
| `bar`, `heatmap`, `pie`, `waterfall`  | A value for each group, up to 2,000 groups and 400 series | The layout's `group_by`, `split_by`, `measures` |

- `axis: "tenor"` puts tenors such as `3M` and `10Y` in order along a line's x axis.
- `reverse_y` turns the value axis upside down, for yields. `rising: "loss"` colours a rise as a loss.
- `compare` draws each series as its change from the first point shown.
- A user zooms with the wheel or `+` and `-`, pans by dragging, and resets with a double click or `0`. On a line or area
  chart, Shift and a drag gives `onBrush` the filters for the range, to pass to another component.
- Times with a zone read in New York on an axis, in cells and in tooltips, unless the column's format names another:
  `{ zone: "Europe/London" }`. Times without one read as they are stored.

## Formats and orders

A layout's `formats` say how a column reads in cells, axes, tooltips and exports. Without one, a column takes the format
its API declares in the Arrow field's `basis.format` metadata.

| Format                                      | 0.0525, 99.515625 or 5,000,000 reads |
| ------------------------------------------- | ------------------------------------ |
| `{ percent: true }`                         | `5.25%`                              |
| `{ bps: true }`                             | `525 bp`                             |
| `{ thirty_seconds: "halves" }`              | `99-16+`                             |
| `{ abbreviate: "millions" }`                | `5.0M`                               |
| `{ abbreviate: "millions", suffixes: "par" }` | `5.0MM`                            |
| `{ negative: "parentheses" }`               | `5,000,000.00`; `(5.00)` for −5      |

A column of years needs `{ thousands: false }`, or its cells and tooltips read `2,020`.

Text sorts alphabetically unless the layout's `orders` say otherwise: `"tenor"` by length, `"rating"` best first,
`{ values: ["Low", "High"] }` as listed, or `{ by: "column" }` by another column's smallest value.

## Save a layout

A layout is plain JSON. Check one that comes from storage or a link before using it, since a column may have gone:

```tsx
import { checkLayout } from "@basis/ui/analytics";
import type { Layout } from "@basis/ui/analytics";

export function savedLayout(): Layout | null {
  const text = localStorage.getItem("positions-layout");
  const checked = text === null ? null : checkLayout(JSON.parse(text));
  return checked?.ok === true ? checked.layout : null;
}
```

`checkLayout` checks the layout's shape. A column the table doesn't have is found when the view opens: the grid shows the
reason and a button that clears it, and `onError` tells the page.

## When something goes wrong

- **A load fails:** `useDataset` gives `status: "failed"` and `error`, and the components show it.
- **A reload fails:** the rows stay, `refreshError` says why, and so does the status bar.
- **The engine runs out of memory:** it restarts and loads its tables again. After a third time in a row it stops, and
  asks the user to reload the page.
- **The signed-in user changes:** every table is dropped and loaded again for the new user.
- **In tests with `BASIS_TEST_DOM=node`:** there is no worker, so tables stay `loading`. Test what a grid shows in the
  browser, where `vp test` runs by default.

## Read a view's rows yourself

`useView` opens a view and gives its frames, for a figure in a card or a drawing of your own. Read a cell with `text`, as
the grid shows it, or with `value`, whose `kind` says what it holds.

```tsx
import { useView } from "@basis/ui/analytics";

import { usePositions } from "#data/positions.ts";

export function LargestFund() {
  const { frame } = useView(usePositions(), {
    group_by: ["fund"],
    group_sort: { by: { measure: 0 }, descending: true },
    measures: [{ aggregate: "sum", column: "market_value_usd" }],
  });
  const fund = frame?.groups[0]?.value(0);
  const total = frame?.columns[0]?.text(0);
  return <p>{fund?.kind === "text" ? `${fund.value}: ${total ?? ""}` : "Loading…"}</p>;
}
```

## Accessibility

The canvas has one focused cell that a screen reader reads, with its column's title. Selections, totals and the status
bar are announced, and the toolbar, menus and settings are ordinary controls. That works for a keyboard user. A blind
user can check cells one at a time but can't browse the table, so offer the CSV export or a `Table` of the main figures.

## More

`packages/showcase` in basis-ui's repo uses all three in an app. How the engine works, and the rules its numbers follow,
are in `packages/parallax/docs/design.md` there.

## License

Apache License 2.0. See [LICENSE](LICENSE).
