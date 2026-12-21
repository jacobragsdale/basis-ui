# Agent guide

The showcase is a fixed-income workbench on `@basis/ui`, written as one of the firm's apps would be. Copy from it, and
use it to see a change to either package in a real app. [The guide](../ui/README.md) says how apps are built, and
[the analytics guide](../parallax/README.md) covers the grid, pivot and charts.

- It has no API. Every request is answered from `fixtures/`, whose tables are in `fixtures/data/`: 1,000 made-up trades
  and positions, 600 bonds, a year's Treasury curves and a month's attribution. The overview's figures are summed from
  those positions. Only some bonds have a page of their own; the rest are answered with random values.
- `openapi.json` describes the API it imagines. After changing it, run `vp run client-pull`, and never edit
  `src/api/generated`.
- It uses the built packages. After changing `packages/ui`, run `vp run @basis/ui#build`; after changing
  `packages/parallax`, run `vp run @basis/parallax#build`.

```sh
vp dev                          # the app, on fixtures
vp test                         # every route opens on its fixtures, and the tests of its pages
vp build --mode fixtures        # static files that need no API; vp preview serves them
```
