# A TypeScript worker for 250,000 rows

**Keep the production WebAssembly engine.** The TypeScript worker can run this grid and pivot.
Scrolling was smooth, and on an unrestricted CPU a repeat of the four-level pivot took about 80 ms.
Under a shared CPU quota the first text sort took 352 ms and first search 780 ms. The current worker
took 52 and 71 ms. Removing WebAssembly would save about 1.1 MB Brotli on this route only if nothing
else needs it. The current worker also handles charts, spreadsheet export and larger tables.

## Plan and acceptance criteria

Keep the production build and package exports unchanged. Select a TypeScript module worker through
`ParallaxProvider` in the scale harness. Use the real layouts, control protocol, Arrow frames, Grid and Pivot.
Support the complete benchmark workload, text groups, exact sums and counts. Reject unsupported operations.
Check typed values, displayed and copied text, nulls, overflow, split headers, expansion and lifecycle against
the production engine. Run both in headless Chromium on identical seed-42 data, with and without a CPU quota.

After Neon xhigh review, include primary-key ties, a bounded sort cache, raw Arrow buffers, aggregate arrays,
shared formatting, schema metadata, failed reloads, differential tests and separate first-use and warm measurements.
Publish a complete table atomically after reading the stream. Measure that cost in time to first rows.

For this experiment I would consider a switch only with correct results, no material scroll regression,
peak proportional browser memory within 25% of the current engine and, under the quota, first rows within
3 seconds, ordinary sort and filter changes within 150 ms and the reference pivot within 500 ms. Include
first-use costs in that judgment. Charts and spreadsheet export require their own decision.

## Try it

From a workspace with dependencies installed, run `vp run @basis/parallax#prototype`. Open either printed
loopback URL in Chrome or Edge. Stop the preview with Ctrl+C. The grid and pivot use the usual components,
provider and layout schema. The preview generates smaller schemas in TypeScript with 250,000 rows each.
Its random data lives with its build. The benchmark uses separate, reproducible fixtures.

The prototype source is in `packages/parallax/src/prototype`. Its worker reads complete Arrow IPC streams
or transferred response chunks with an explicit IPC end marker. It waits for the stream to finish, reads
batches from the pieces and stages replacement views together. Keeping the old table on failure costs
memory during reload. A dataset has its own column caches, primary-key order and up to eight sorted
permutations. The worker encodes repeated UTF-8 strings once per dictionary, checks hash hits byte for
byte, sorts safe integer ranges by stable byte passes and falls back to comparison sorting for other keys.
It applies text predicates once per distinct value. Formatting and serialization cover the requested window.

Pivots group text keys by parent and dictionary id. Each measure accumulates at the leaves, then sums
roll up to parents, including totals across split columns. The sum of absolute unscaled inputs bounds every
partial sum. When that bound cannot guarantee exact integer arithmetic, the whole measure uses bigint.
A result beyond 38 digits is flagged. Expansion reuses the aggregated tree.

### Boundaries

- The prototype caps each dataset at 250,000 rows, each grouping axis at 12 levels and 300,000 nodes
  including the root, a pivot at 1,000 data columns and four million dense measure cells, and a fetch at
  one million data cells. High-cardinality splits can reach these limits well below 250,000 rows.
- It handles plain UTF-8, booleans, signed 32/64-bit integers, Float64, nonnegative-scale Decimal128,
  Date32 and microsecond timestamps. Timestamp filter operands are outside this experiment.
- Pivot measures support row counts, non-null counts and exact integer or decimal sums. Floating-point
  sums, other aggregates, unit-aware or relative measures, custom orders, detail groups, top-N, having,
  flat totals, cell styles, charts and export are outside scope. The shared toolbar still offers actions
  the worker refuses. Unsupported requests return errors. Reload replaces a table in full.
- This is internal. No application import, package entry or default worker changes.

## Reproduce the comparison

Use Node 26.15.0, Vite+ 1.5.0, TypeScript 7.0.2, Arrow JS 21.2.0, protobuf 2.16.0,
Playwright 1.64.1 and headless Chromium 156.0.8078.4. The reference is the engine from
`525836b`, Rust 1.99.1 and wasm-bindgen 0.2.130. The reference build and seed-42 data generator
require Rust. The standalone preview above does not.

```sh
export CARGO_BUILD_JOBS=1
vp run @basis/parallax#build
cd packages/parallax
vp test run --maxWorkers 1 typescript-worker
node tests/perf/bench.ts --engine wasm --sizes 250000 --ratios 1 --rounds 3 --budgets none --out test-results/wasm.json
node tests/perf/bench.ts --engine ts --prebuilt --sizes 250000 --ratios 1 --rounds 3 --budgets none --out test-results/ts.json
node tests/perf/parity.ts
```

Both engines ran the same trades (76 MB, 25 columns) and positions (115 MB, 40 columns) on a Ryzen 7
8745HS, 1400 × 900 CSS pixels, device scale 1, GPU disabled. The restricted runs use
`systemd-run --user --scope -p CPUQuota=40% -p CPUQuotaPeriodSec=10ms` for the whole browser.
The harness serves uncompressed local files. The transfer-size comparison below is separate.

The browser tests run the candidate with WebAssembly disabled and compare full small results against the
production worker. The scale check compares row and column counts, headers, split keys, exact values,
flags, displayed and copied text, group keys and tree state for up to 31 rows each at the beginning, middle
and end of each of 28 layouts and steps. These windows matched. This samples the large results and does
not establish full equivalence. See the unit suite for arithmetic, sorting, filters, bounds and chunking.

## Results on 2026-12-12

Each load is a single cold navigation, in milliseconds. The production worker can show a partial
result. The TypeScript worker shows a complete result when ready. The harness's loaded time is the later
of the load notification and the first draw. It can precede the final refresh of a progressive view.

| Dataset   | CPU       | Wasm first rows | TS first rows | Wasm loaded | TS loaded |
| --------- | --------- | --------------: | ------------: | ----------: | --------: |
| trades    | plain     |             238 |           285 |         322 |       285 |
| trades    | throttled |            1792 |          1740 |        2400 |      1740 |
| positions | plain     |             265 |           560 |         540 |       560 |
| positions | throttled |            2322 |          3428 |        3627 |      3428 |

### Layout changes

Time from changing a layout to the canvas draw in milliseconds. Each cell gives **first / warm**.
First is that step in round one. Warm is the midpoint of rounds two and three. Earlier steps can
prepare data used by later ones, and all steps include page work. The initial positions view is
already the reference pivot. The timed reference step rebuilds it after switching to two other pivots.
It groups fund, strategy, sector and ticker by asset class with two sums and a count, three levels open,
64,544 visible rows and 15 columns.

| Step              | Wasm plain | TS plain | Wasm restricted | TS restricted |
| ----------------- | ---------: | -------: | --------------: | ------------: |
| `sortText`        |    13 / 12 |  59 / 24 |         52 / 61 |     352 / 103 |
| `toggleText`      |     7 / 24 |  32 / 30 |        33 / 102 |      181 / 97 |
| `sortNumber`      |    12 / 23 |  63 / 26 |        100 / 95 |     310 / 101 |
| `toggleNumber`    |    15 / 11 |  31 / 29 |         62 / 47 |      149 / 99 |
| `sortDate`        |     8 / 19 |  29 / 30 |         50 / 60 |      102 / 74 |
| `toggleDate`      |      5 / 7 |  14 / 29 |         16 / 43 |      92 / 104 |
| `filterUnderSort` |    10 / 12 |  27 / 29 |         71 / 45 |     182 / 111 |
| `reset`           |     14 / 8 |   9 / 28 |         72 / 56 |       62 / 89 |
| `filter`          |     9 / 13 |  15 / 29 |         33 / 67 |     120 / 103 |
| `filterIn`        |    14 / 19 |   9 / 29 |         32 / 51 |     102 / 103 |
| `filterContains`  |     9 / 15 |  33 / 29 |         23 / 57 |     181 / 114 |
| `filterNotNull`   |    14 / 13 |  35 / 29 |         20 / 54 |      161 / 97 |
| `filterInteger`   |     6 / 11 |  26 / 28 |         48 / 48 |     129 / 130 |
| `filterDate`      |    30 / 10 |  45 / 28 |         32 / 38 |      160 / 82 |
| `filterDecimal`   |    11 / 11 |  26 / 27 |        119 / 32 |     256 / 111 |
| `filterDateRange` |    13 / 18 |  26 / 31 |         52 / 74 |     180 / 143 |
| `filterAdded`     |    24 / 17 |  31 / 26 |         70 / 51 |     194 / 109 |
| `clearFilter`     |     7 / 11 |  25 / 22 |         62 / 41 |     121 / 146 |
| `search`          |     9 / 11 | 164 / 30 |         71 / 51 |     780 / 126 |
| `clearSearch`     |    13 / 10 |  26 / 30 |         28 / 38 |      112 / 87 |
| `pivotByRegion`   |    23 / 28 |  67 / 29 |        93 / 117 |     337 / 119 |
| `pivotByBook`     |    25 / 27 |  75 / 29 |        100 / 84 |     348 / 113 |
| `referencePivot`  |    89 / 85 |  89 / 80 |       400 / 301 |     449 / 411 |
| `expandAll`       |    15 / 24 |  21 / 18 |         72 / 65 |     129 / 106 |
| `collapseAll`     |      8 / 7 |  11 / 13 |         32 / 22 |       62 / 44 |
| `reopen`          |    13 / 23 |  30 / 20 |         61 / 85 |      140 / 63 |

### Browser memory and scrolling

Proportional set size in decimal MB across browser processes, including shared memory in proportion
to use. The peak is sampled every 250 ms and can miss short spikes. The after column is taken after
three rounds, before explicitly collecting garbage again. Scroll p95 is the median 95th percentile
animation frame interval in milliseconds for three 240-frame scrolls at three rows per frame.
The interval measures frame pacing. It does not prove that every row arrived before every paint.

| Data      | CPU       | Engine | At rest | After | After collection | Peak | Scroll p95 |
| --------- | --------- | ------ | ------: | ----: | ---------------: | ---: | ---------: |
| trades    | plain     | Wasm   |     349 |   393 |              368 |  411 |       16.7 |
| trades    | plain     | TS     |     334 |   441 |              411 |  477 |       16.8 |
| trades    | throttled | Wasm   |     350 |   396 |              366 |  399 |       16.8 |
| trades    | throttled | TS     |     341 |   422 |              398 |  442 |       16.7 |
| positions | plain     | Wasm   |     412 |   422 |              416 |  498 |       16.8 |
| positions | plain     | TS     |     414 |   465 |              457 |  507 |       16.8 |
| positions | throttled | Wasm   |     410 |   423 |              417 |  500 |       16.7 |
| positions | throttled | TS     |     414 |   495 |              459 |  513 |       16.8 |

The prototype worker was 93,814 bytes Brotli. The production Wasm file alone was 1,194,325 bytes,
plus approximately 5 kB for the worker script. Both routes still load the shared UI. The preview and
test worker have no Wasm dependency.

## Decision

- **Can TypeScript handle 250,000 rows with these pivots? Yes.** The prototype met the memory and
  scrolling goals. Under the quota its median reference rebuild was 449 ms against 319 ms, with a
  range of 291–531 ms for TypeScript. This small sample gives little confidence in a strict 500 ms ceiling.
- **Did it meet every first-use goal? No.** The initial pivot took 3.43 s to show rows against 2.32 s.
  First search and several sorts and filters also missed the target. The worker defers column preparation
  until a query needs it. Faster full loading of trades came with more work on that first interaction.
  Keep progressive loading in production. If continuing the experiment, measure preparing searchable
  columns during idle time and publishing the first Arrow batch before the rest.
- **Should apps switch or ship two engines? No.** Keep one production engine. A replacement would first
  need the rest of the aggregates, chart and export paths, larger workloads, and wider correctness coverage.
  Keep the standalone TypeScript version available for experiments.

### Still to verify at the firm

A CPU quota cannot reproduce Citrix rendering or the firm's data. Repeat the same views on a shared
desktop and record cold first rows, first search, repeat pivot changes, browser memory and visible
scroll lag before reconsidering the default.
