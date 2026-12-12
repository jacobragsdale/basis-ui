# Parallax, charts and Rust

Part of [the basis-ui design](../design.md). [The decisions](../decisions.md) give each decision's date and reason.

## Analytics in @basis/ui

Import from `@basis/ui/analytics` inside a lazy route. The package root has no import of this entry. The Rust
workspace keeps its own build and benchmarks. The analytics build runs after the UI build, writes the worker
and WebAssembly beside the entry, and stages them in `packages/ui/analytics` with the Apache license and docs.
The UI prepack hook runs that build. Normal core development needs no Rust installation. The old package forwards
the public entry, styles, worker and internals to the installed UI so mixed imports share a provider.

Grid and Pivot own edits after `defaultLayout`, with an optional observer. A controlled view takes `layout` and
`onLayoutChange` as a pair. One layout keeps related measures, sorts and widths consistent. Page filters enter
the engine as a separate prefix to the editable filters. The engine view, selection and exports see both. The
editable layout and saved view contain only grid edits. Pivot passes the page constraints to drilled rows too.
Typed datasets constrain keys, chart fields, source widths and ordering by another column. Stored layouts still
need `checkLayout` and the engine's schema check. See [small chart measurements](../spikes/small-chart-fast-path.md).

Parallax runs only in the browser. Its Rust engine, compiled to WebAssembly, runs in a Web Worker so that pivots never
block the page on a shared Citrix CPU, and it loads Arrow that the app fetches from its API through the generated
client. Its server and connectors are deleted: the WebSocket server, the dataset registry and its hot reload, the expose
rules and the SQL registry, the SQL Server, Oracle, Mongo, Parquet and HTTP connectors, the NFS cache, ODBC and Oracle
Instant Client, and CI's three database containers. About 3,000 lines of Rust go, and about 15,000 stay: the engine, the
session layer, the protocol between the page and its worker, and the wasm wrapper. Excel export moves into the wasm
build, where each xlsx cell holds about 190 bytes of memory that is never returned, so xlsx stops at 1,000,000 cells
and larger exports are CSV, written in chunks.

The reason is that the browser can hold the data. A server that holds data the browser cannot is cost without benefit
when the engine alone holds the tables, and every app would have needed one deployed beside it. A documented limit
replaces it, and a larger load fails before it starts, with a message that names the limit. Spike 0.3 set it at 150,000
rows of a positions-shaped table and 70 MB of Arrow, whichever comes first: time follows rows and memory follows bytes.
At 150,000 rows the reference pivot met its 500 ms budget with the CPU held to a quarter, and the engine held 350 MB.

The review of 2026-11-09 lifted the limit in a copy of the built demo: the engine as it stood loaded 2,000,000 trades,
and its time and memory grew in a straight line with rows, so what bounds it is memory, the load and the first sort,
each with a cause that step 6.3 removes. The limit is restated in bytes of Arrow, since memory follows bytes: step 6.3.9
sets it from the scale harness, expected near 500 MB, and drops the row limit or sets it far above. On 2026-11-10 step
6.3.9 set it at 500 MB of Arrow, about 1,000,000 rows of 40 columns, which take 449 MB of WebAssembly and 1.3 GB of
browser at their peak, and 10,000,000 rows, as many as the grid's scrollbar lands on. The budgets are stated against a
Citrix session of about 4 virtual CPUs and 16 GB, the maintainer's figure, until step 6.10 measures a desktop; that
repeat of spike 0.3 also restates parallax's 300 MB memory budget, written for views held on a server, for tables held
in the browser. Threads, sharded workers, 64-bit memory and a remote engine stay out: wide tables of 5,000,000 rows do
not fit in 4 GB, and a session's 16 GB binds first. The session layer stays independent of its transport, so a remote
engine remains possible. A load past the engine's memory traps the wasm, so the worker treats a trap as fatal: it fails
every view with the reason and starts again.

The grid gains cells that draw data bars, heat, badges, sparklines and links, a context menu at the pointer, and saved
views, by the maintainer's choice on [2026-11-09](../decisions.md#decided), so that a desk reads magnitude and status at a glance and keeps the
layouts it builds (steps 6.6.1 to 6.6.3, built on 2026-11-11). The cells are kinds a layout declares for a column and the canvas
draws, not React renderers, since a canvas cannot host one for each cell. Live updates with flashing cells, and cell
editing, stay deferred; the engine already applies a keyed reload as a diff, so the door stays open.

React components replaced the 44 Angular component files of its web layer in step 2.6, the canvas renderers, the
formatter, the charts and the technical-analysis tools ported unchanged and checked pixel for pixel against the Angular
layer's, and the DuckDB comparisons that test the engine's numbers stayed. Each column is formatted by the display
format its Arrow field carries, as [Numbers](numbers.md#numbers) describes. App developers install one npm package with the wasm
built into it, and Rust stays inside this repo's build. Parallax keeps its Apache-2.0 license.

Step 2.7 deleted the Angular layer, `packages/parallax/web`: the Angular library, its demo app, their own pnpm
workspace, ESLint, Prettier and unit tests, their Playwright specs and screenshots, CI's two Angular jobs, and the
script that recorded the Angular pivot's canvas, about 25,000 lines with the lockfile left out. The protocol's
TypeScript is generated in the package itself, by `buf generate`. The demo is now a React app on `@basis/ui`,
`packages/parallax-demo`, which runs the package's build as an app does: the grid, pivot and charts over generated
positions, trades, prices and bonds, with the performance overlay, served as static files and screenshotted in every
theme, light and dark; its theme studio moved to the gallery (step 6.5.8).

## Charts

Every chart is parallax's. Parallax draws on Canvas 2D after its engine, in a worker, reduces the data to pixels, and it
draws line, area, bar (across or stacked), scatter (a dot per row, or a density past 5,000 rows), heatmap,
histogram, candlestick, OHLC, pie and donut charts. It adds a trading-time axis, technical-analysis indicators, panes,
drawings and a compare mode, and it formats numbers and times by the grid's rules. One chart system means one look, one formatter, one time zone and
one way to interact.

Those kinds came from equity charting, and a study of what the fixed-income systems the firm's users know show them
(Aladdin, PORT, Yield Book, FactSet, BarraOne, ICE and Marquee) found seven gaps, which [roadmap step
2.8](../roadmap.md#phase-2-parallax-in-the-browser) closes:

- A relative-value scatter draws each bond as a dot, coloured and sized by columns, with the API's fitted curve,
  rather than as a density (step 2.8.1, built).
- Tenors and ratings sort as a desk reads them, groups can sort by another column, and curves get a tenor axis from
  `3M` to `30Y` (step 2.8.2, built).
- The grid's formatter writes basis points, Treasury 32nds and par amounts' `M` and `MM`, so that a value reads the
  same in the grid as in `Bps` and `Price32` (step 2.8.3, built).
- The trading axis takes SIFMA's calendar, its early closes, and sessions that open the evening before (step
  2.8.4, built).
- Waterfalls draw attribution and P&L explain, their steps the engine's running totals (step 2.8.5, built).
- Panes under a chart take any columns, for curves on several dates with their change in basis points below (step
  2.8.6, built).
- An axis can be reversed, for yields, and a chart says whether a rise takes the gain colour or the loss colour (step
  2.8.7, built).

Analytics stay in the API: curve fits, key-rate durations, scenario P&L and attribution arrive as columns, and
parallax draws them. With those additions, parallax draws what the firm's dashboards need.

Two additions fit it to small charts. A small-data API, such as `<Chart rows={rows} kind="bar" x="sector"
y="exposure" />`, builds the Arrow table itself, so a ten-bar chart does not feel like loading an engine. And
`@basis/ui`'s SVG `Sparkline` and in-cell bar serve the places too small for parallax. A canvas is invisible to screen
readers, so every chart carries a text alternative.

Recharts, the most used React chart library and what shadcn's Chart wraps, draws one SVG element per mark on the main
thread, and has no financial charts. Its line and bar charts are 118 kB gzipped. Parallax's wasm, export included, is
1.01 MB brotli, which a page whose only chart is small still downloads, once, before the browser caches it. In spike
0.3 such a page drew its chart 89 ms after navigation cold and 57 ms warm on the build host, and 506 ms and 320 ms with
its CPU held to a quarter, a rough stand-in for a Citrix desktop. That needs no Recharts; the Citrix repeat confirms it,
and if a chart-only page proves too slow there, Recharts behind a cap on its points is the fallback.

## Rust and WebAssembly

The [250,000-row TypeScript experiment](../spikes/typescript-worker.md) runs Grid and Pivot through the same
provider and worker protocol. Try it with `vp run @basis/parallax#prototype`. The worker lives under
`src/prototype` and only the harness and tests import it. Apps continue to use the production engine.

Rust runs in the browser only where it wins, measured on a Citrix desktop's CPU or in memory, and always in a Web
Worker, prebuilt inside a package, so no app compiles Rust. It already wins in parallax: the pivot engine with its exact
sums, the chart reduction, and Excel export. Reading uploaded spreadsheets was the next candidate, and lost: calamine
in wasm read an .xlsx of 10,000 rows 79 ms faster than a TypeScript reader with no dependency, with the CPU held to a
quarter, for 291 KB more to download and a module of its own, so `@basis/ui` reads .xlsx in TypeScript
([spike](../spikes/xlsx-reader.md)). calamine stays the reader for .xls, .xlsb and .ods if the firm's users need them.
Components,
forms, routing, small tables and JSON stay in TypeScript: the browser's `JSON.parse` is native, and copying data into
wasm costs more than the parse saves.

WebAssembly memory grows and never shrinks, so heavy work runs in a worker that the page can end to free its memory,
and the packages share one wasm module rather than loading one per feature.

On desktop desktops without a GPU, `Grid` reads CSS system colours when `forced-colors: active` is enabled, draws a
zero-axis line on signed in-cell bars, routes header right-clicks to the column menu, isolates maximized views as
shortcut layers without full-screen backdrop fades, offers a `"Reset layout"` action in the column chooser, pins active
cell focus to `rowKey` across reload diffs, triggers cell tooltips and group/flag announcements for keyboard focus,
supports `staleAfter` highlighting and click-to-copy summary readings in the status bar, and accepts a `batchActions`
toolbar slot for selected rows.
