# Small chart startup

On 2026-12-11 a production Vite build rendered a three-row bar chart inside a fresh ParallaxProvider.
Chromium 158.0.8127.18 ran headless with GPU disabled. Each sample opened a fresh context on localhost.
The clock started at navigation and stopped when the chart summary reported three groups. This measures
the page and engine up to the first result. It does not measure paint or network latency on a desk.

| Chromium page CPU setting | Three samples in ms | Median |
| ------------------------- | ------------------- | ------ |
| Normal                    | 171, 173, 174       | 173    |
| Fourfold slowdown         | 497, 500, 502       | 500    |

The worker script weighed 5,116 bytes gzipped and WebAssembly weighed 1,544,013 bytes gzipped.
Page CPU throttling does not reproduce a shared Citrix CPU or guarantee the same slowdown in a worker.
The scale harness in `packages/parallax/tests/perf` measures large-table first results, interaction and
memory separately.

Keep one chart renderer. The cold request is substantial, so load it in the route that uses it. Use the
existing Sparkline or CellBar for a compact indicator. A second implementation would have to match exact
aggregation, formatting, keyboard behavior and hit testing. Revisit it if a measured desk workload needs
full charts before the worker can start.

## Worker lifetime

In the showcase fixture build, start on the booking page, open the blotter and wait for 100,000 rows,
then return to booking. Across three trips Chromium reported zero dedicated workers initially, one on
the blotter and zero after each return. Playwright observed the worker close each time. After garbage
collection the page's JavaScript heap on return measured 15, 16 and 16 MB. These samples exclude worker
memory and are a check on teardown, not a bound on process memory. Use the scale harness for peak RSS.
