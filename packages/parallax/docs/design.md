# How Parallax is designed

Parallax is the grid, pivot and chart engine behind `@basis/ui/analytics`: Rust compiled to WebAssembly, run in a Web
Worker, with a React layer that draws on canvases. [basis-ui's design](../../../docs/design.md) says where it fits and
what its limits are. This page explains how the engine works and the rules its numbers follow. The app's side is in
[the guide](../README.md).

## Inside the engine

A table stores each column as a typed vector with a validity bitmap, one entry
per slot. A slot is stable for the life of a row:

- an update overwrites the slot in place
- a delete frees it for reuse
- a hash index of slots finds the slot for a primary key, built by the first
  load that has to look one up

Text columns are dictionary-encoded. Each dictionary keeps a rank for every
string in the engine's text order, so sorting and grouping compare integers
instead of strings. Arrow is the format at the edges: loads arrive as Arrow
batches, and every window leaves as one.

A load into a table is a diff against its contents. New keys are inserted,
changed rows are updated in place, and missing keys are deleted; without a
primary key, a row's place in the load is its key. The load is validated in full
before anything changes. The result is a change set: the old images of removed
and overwritten rows, and the slots of new and updated ones.

Each batch of a reload is compared with the table as it arrives, and only what
differs is kept: the changed rows of the columns that changed, and the new rows.
WebAssembly memory never shrinks, so the copy a reload once staged of every
column stayed for the life of the page. A source asked again mostly sends its
rows in the same order, so a row is looked for in the slot after the last one's
first, and in the index only when it is not there. A load that changes more than
a quarter of the rows keeps no old images, and its views build themselves again.
Reloading 1,000,000 positions with 1% of the rows changed took 260 ms natively
this way, against 790 ms, and 1 MB more memory at its peak, against 465 MB
(2026-12-21).

A view is a pipeline over a table:

1. filter
2. computed columns
3. group or pivot
4. aggregate
5. sort
6. the window the screen asks for

A grouped view applies a change set as a diff, as Perspective does. It removes
the old images' contributions and adds the new rows'. That gives the same
state as building the view from scratch, which the tests check after random
streams of loads. Its main use is refresh. About 90% of pages show snapshot
data, and applying a reload as a diff keeps an open pivot's expanded rows, sort
and scroll position intact. A pivot whose measures all add up is built again
instead once a change holds a third of the rows, since a build reads each row
once into flat arrays; a reload that changed nothing leaves every view as it is.

A flat view re-filters and re-sorts the table on every change, on the worker's
one thread.

Text is stored as dictionary codes, so a filter on a text column decides each
distinct string once. It keeps a bit per code saying whether that string
passes, and testing a row reads its code and one bit; new strings are decided
as a reload interns them. Removed rows share the table's codes, so they are
tested the same way. On 1,000,000 trades, a "contains" filter on the
ticker took 1.4 ms this way, against 27 ms when each row's text was lowered
and searched (2026-11-03). Text conditions ignore case: contains, does not
contain, starts with and ends with. "Does not contain" keeps blanks, as a
spreadsheet does. A filter may test several columns and pass when its
condition holds in any of them, which is how a search across a grid's columns
runs.

A grouped view keeps a tree. The root is the grand total, and each level below
groups by one more column. Every node is fed directly by base rows, so no total
is computed from other totals. Column pivots keep one cell per node and
column-pivot key, next to the node's own row total.

The aggregates are sum, count, mean, weighted mean, minimum, maximum, first,
last, distinct count, variance, standard deviation, median and percentiles.

- **Sum, count, mean, variance and weighted mean** are kept at every node as
  exact sums that can be reversed. A change costs constant time per node.
- **Minimum, maximum, first, last, distinct count, median and percentiles** keep
  value counts at the leaf nodes only. Nodes above merge their leaves when a
  value is needed, which keeps memory proportional to the rows rather than to
  rows times levels.

Pivots support:

- several row and column levels
- subtotals and grand totals
- expand and collapse state that survives refreshes and re-sorts
- sorting by any aggregate within a level
- filters on raw values and on aggregates
- top-N per level, with an "Other" row
- percentage of parent, row, column or grand total
- running totals among siblings in their order, Excel's "Running Total In",
  from exact sums, for sums and counts
- drill-through to the underlying rows
- several measures at once

A grid can be grouped too, keeping its rows: a detail view. Its innermost
groups expand into their rows, in the grid's sort, and each group row carries a
count of its rows. The grand total is the grid's totals row rather than a row
of its own. Detail rows are kept as runs, one per group, so a million rows cost
a group's entry rather than one each. The rows that pass are gathered by group
the first time any show, and each group is sorted the first time its rows show;
on 1,000,000 trades grouped two levels deep, that first window took 23 ms and
later ones under 2 ms. A detail view takes no column pivots, measures, top-N or
aggregate filters, and sorts its groups by their keys.

## What "never wrong" means

parallax treats a plausible but wrong number as worse than an error. Every rule
in this section follows from that.

### Numbers

Money columns use exact decimals (Arrow Decimal128) alongside f64, i64 and
time-zone-aware timestamps. Floating-point sums are exact until one final
rounding: each double is added to a fixed-point integer wide enough for every
finite double (a Kulisch accumulator), and the total is rounded once. The `xsum`
crate, the first choice, returned a neighbouring double for some single values,
so the engine carries its own accumulator and the tests compare it with a port of
CPython's `math.fsum`. A total comes out the same, to the last bit, however it is
computed:

- incrementally
- from scratch
- in the browser
- natively
- in DuckDB

Removing a value adds its negative, which is equally exact. Integer and
decimal sums accumulate in 256-bit integers. A decimal sum that cannot fit 38
digits shows an overflow marker instead of a wrapped value. A mean is the exact
sum divided by the count, rounded once.

The sample variance of doubles comes from the exact sums of values and of
squares, each square added without error. Big-integer arithmetic then divides
once. A group of identical values therefore has a variance of exactly zero,
not a rounding residue. Percentiles of decimals are reported as doubles at full
interpolated precision. DuckDB instead rounds them to the column's scale.

Every subtotal and grand total is computed from base rows, never from other
subtotals, so no average is an average of averages. Percent-of-total with a
zero denominator shows a dash. Distinct counts are exact. Percentiles
interpolate linearly, matching Excel's `PERCENTILE.INC` and DuckDB's
`quantile_cont`.

A column can declare its unit, either fixed (`USD`) or taken from another
column (`currency`). When a group mixes units, the cell reads "mixed" and lists
the units on hover. The exception is when the layout converts through a
declared FX-rate column. The same guard covers percent against basis points.

### Nulls, NaN and text

Nulls follow SQL rules:

- Aggregates skip nulls.
- `count(*)` and `count(column)` stay distinct.
- A null group key appears as "(blank)" and sorts last.

NaN becomes null at load time and is counted in the view's data-quality badge,
so the substitution is visible. Positive and negative infinity are kept.

Text sorts case-insensitively, with a case-sensitive tie-break and nulls last.
There is no locale-dependent collation, so the order is the same on every
machine and matches the test oracle.

A layout can give a text column another order, in its `orders`:

- `"tenor"` orders tenors by length, so a ladder reads `1Y, 2Y, 10Y` rather
  than `10Y, 1Y, 2Y`. A tenor is a whole number
  from 1 to 9999 and `D`, `W`, `M` or `Y`, in either case, a month being a
  twelfth of a Julian year, so `12M` and `1Y` are alike.
- `"rating"` orders credit ratings best first, on S&P's and Fitch's scale and
  Moody's, a notch of one alike with the same notch of the other: `AAA` and
  `Aaa`, `BBB-` and `Baa3`, down to the defaults.
- `{"values": [...]}` orders the values as listed.
- `{"by": "column"}` orders each value by another column's smallest value
  among the rows that have it, such as a tenor bucket by its bonds' shortest
  maturity, over every row of the table, whatever the view's filters.

Keys an order cannot place, such as `NR` among ratings, come after the rest,
keys it places alike follow each other in text order, and nulls come last.
Each order becomes a rank for every string of the column's dictionary, kept
with the view and ranked again as loads add strings or change the column an
order reads, so sorting still compares integers. Groups at every level, column
pivots, flat and detail sorts, a filter menu's values, a chart's series and
the categories of bars, heatmaps and pies follow it; a descending sort reverses
it, nulls still last. Filters still compare text: under a rating order,
"greater than BBB" would read as worse than BBB, so a filter on ratings lists
them instead. The tests check every order against DuckDB, which orders the same
rows by SQL written apart from the engine's parser.

### Display

One formatter, in the engine, writes every number. Frames carry its text next to each value, so the
browser draws what the engine wrote and never formats a number itself. It
follows Excel's display rules: a double is rounded to 15 significant digits, then
to the shown decimals, both half away from zero. So 2.675 at two decimals shows
as 2.68, as it does in Excel.

Exact decimals and integers skip the 15-digit step: they never were doubles. A
decimal of 15 significant digits or fewer converts to a double and back
unchanged, so Excel shows the same digits. A longer one shows in full.

- A value that rounds to zero never shows a minus sign.
- A number too wide for its column shows `###`, as Excel does, never with
  digits clipped off.
- Text truncates with an ellipsis and shows in full on hover.
- K/M/B abbreviations are opt-in per column and always show the suffix. With
  `suffixes: "par"` they read `M`, `MM` and `BN`, as bond markets write par
  amounts and as `@basis/ui`'s `AmountInput` reads them back.
- Basis points, `bps: true`, write a rate or spread as `25 bp` with a
  no-break space. A rate is a fraction, 0.0025 here, the one unit APIs send
  rates and spreads in, so there is no unit to choose. Treasury prices in
  32nds, `thirty_seconds`, write 99.515625 as `99-16+`, to the finest step the
  column asks for: a 32nd, or a half, quarter or eighth of one. They are
  `@basis/ui`'s `Bps` and `Price32`, which write through its port of this
  formatter, so a rate or a price reads the same in a card as in the grid, and
  the fixtures check every case of each. A double price is read at its
  shortest digits and rounded to 8 decimals, enough for any 256th of a point,
  before it is rounded to its step, as `Price32` reads one. A format takes one
  of a percentage, an abbreviation, basis points or 32nds.
- Percent, basis-point and K/M/B scaling move the decimal point exactly, before
  the one rounding to the shown decimals.
- Booleans show as `TRUE` and `FALSE`, as in Excel.
- Copy and CSV export carry full-precision values.

A layout sets formats per source column: decimals, thousands separators,
percent, K/M/B and their suffixes, basis points, 32nds, negatives in
parentheses, the display zone, and sub-second digits. A measure takes its
column's format unless it sets its own; counts and variances use their type's
default, and shares of a total show as percentages.

A chart's value axes read in the plotted column's style where it has one a desk
reads: a percentage, basis points, 32nds or par suffixes, with as many decimals
as the step between ticks needs, so a yield's axis reads 5.50% rather than
0.055. The y axes are labelled by `@basis/ui`'s port of the formatter, and an x
axis of numbers by the engine. A 32nds axis steps by a 32nd's halvings, no
finer than the column shows. Other formats keep the axes' round numbers.

Rounding happens only in this formatter. The tests compare it with exact
big-integer arithmetic on random doubles, many of them next to rounding
midpoints, and compare its time zones with DuckDB's.

### Time

Timestamps are stored as UTC instants. They are displayed in a zone that each
column declares, defaulting to `America/New_York`, and headers name the zone.
Digits below the shown precision are cut rather than rounded, so a time never
shows later than it happened and 23:59:59.9 never becomes the next day.

A timestamp without a zone, such as SQL Server's `datetime2`, is a wall-clock
time: it is shown as it is and never moved between zones. An API that knows the
source's zone turns such times into instants before it sends them, and decides
what the hour daylight saving repeats in autumn, and the one it skips in spring,
mean.

Business dates such as trade date stay dates and never pass through a zone.
Chart buckets are cut in the display zone, so a day is a New York day. The
engine uses `jiff` with a bundled, version-pinned time-zone database, so the
native and browser builds agree. Diagnostics show the database version.

### Loads

A load that would change the meaning of the data fails loudly instead:

- Duplicate primary keys are an error, unless the table opts into
  last-one-wins.
- A column that changes type or disappears is an error naming the column.
- A table past the browser's row or byte limit is refused before it is decoded,
  with the limit and its size.

A reload that fails never replaces the last good table. The view keeps the old
data and shows a "refresh failed" badge with the time. Each table records its
row count, its load number and its load times, all visible in the view's info
panel.

Every frame of rows sent to the screen carries two versions: the view
configuration that produced it, and the table load. The UI discards frames
that don't match the current versions. A scroll racing a filter change
therefore can never paint old rows under new headers, and a view never mixes
rows from two loads.

## How the guarantees are tested

The tests compare the engine with independent implementations rather than with
expected values written by hand. Tables and layouts are generated from a seed,
with hostile values among them: nulls, NaN, infinities, negative zero, amounts
of 10^15 beside weights of 10^-12, Unicode tickers, and times where daylight
saving changes.

1. Random tables and layouts run through the engine and through DuckDB, and the
   results must match.
2. Random streams of updates must leave every view identical to one built from
   scratch.
3. The native and WebAssembly builds must answer one fixed conversation byte for
   byte alike. The test holds the replies' fingerprint; update it, in both
   places, only when a change is meant to alter them.
4. The cells the grid draws must match the engine's output, in Chromium.

## The wire protocol

The page and the engine's worker exchange binary messages over `postMessage`,
every view's tagged by its ID.

- Control messages are protobuf: create a view, change its configuration, set
  the visible window, subscribe. The `.proto` files are the single source of
  truth and generate both the Rust and the TypeScript code.
- Data travels as Arrow IPC. The app's table reaches the worker as one Arrow
  stream, moved rather than copied; frames for the visible window come back as
  small streams of their own.
- The worker can send the request for a table itself. The page's source asks for
  it through the `fetch` it is given, and signs, checks and retries it as any
  other, but the body of a response that succeeded stays in the worker. A
  desktop held to part of a CPU spent one to three seconds of the page's thread
  only on receiving 460 MB.
- Every data frame carries the view ID, configuration version, window bounds,
  table load version and source timestamp.
- A client can fetch a window once without moving the view's viewport, which
  is how a copy larger than the screen gets its rows. One fetch is limited to
  1,000,000 cells.
- A grid's layout change carries the window to answer it with, so the reply
  holds the rows to draw and the grid never asks twice. If the rows now end at
  or above the window's first row, as after a search, the window starts again
  at row 0 and the grid scrolls to the top.
- A grid has at most one layout change in flight. A newer change replaces any
  change still waiting, so a small table answers every keystroke and a large
  one never queues a backlog. Viewports and expansions asked for while a change
  waits are sent after it, so that they apply to its layout. The engine answers
  every change that carries a window, if only to refuse it, so a change in
  flight is never left waiting for an answer that won't come.
- A view of at most 20,000 cells, such as a few hundred rows, is fetched whole,
  so scrolling it needs no request. After a search leaves it small, the grid
  asks for rows up to that many cells, so clearing the search needs no request
  either. A larger view is fetched for what is in view, plus 40 rows and two
  columns on every side.
- A chart asks for a chart window instead of a viewport: an x range at a plot
  size in pixels, at most 16,384 each way. The answer is the reduction for that
  window, with the x axis's labelled ticks and every value's text, and a
  refresh pushes it again. Only one chart window per view is in flight; a
  newer one replaces any waiting, as viewports do.
- Each data column in a frame travels with its display text, its cell flags
  (overflow, mixed units, undefined) and, for timestamps, full-precision text
  for copying. Text without flags is shown as it is, so it travels as its
  values alone, which the client reads as its text, a null as nothing. Every Arrow field names its role and column index in its
  metadata, so the client pairs them by index, never by name. Column-pivot names
  can display alike: 1.001 and 1.004 both read 1.00 at two decimals.
- A flat or detail view's frame carries its totals row and its columns'
  domains, which change only with the load, the layout and the columns. A
  frame of the same load, layout version and columns as the last that carried
  them says they are the same rather than sending them again, so a scroll down
  the rows neither encodes nor decodes them, and the client keeps the last
  ones, refusing a frame that keeps parts of a frame it does not hold.
- Names can repeat within a frame: a detail view grouped by a column it also
  shows has that column's group key and its values under one name. Arrow JS
  merges the metadata of same-named fields when it builds a batch, so the client
  reads each field from the schema the stream declares, matching vectors by
  position.

The session code that answers these messages is the same natively and in
WebAssembly, and a fixed conversation must produce byte-identical replies from
both builds, so the two can't drift apart.
