# basis-ui

basis-ui is the TypeScript sibling of [basis](https://github.com/jacobragsdale/basis): the packages a firm's React UIs
are built on — `@basis/ui` and its `@basis/ui/analytics` entry — built with Vite+ for desktop apps calling basis APIs.
The name is a placeholder.

## Packages

- [`packages/ui`](packages/ui): `@basis/ui` — Ink design system (light and dark modes, compact and comfortable densities),
  desktop UI primitives, number/currency/bps/price-32nds formatting, `@basis/ui/markdown`, `@basis/ui/preset`,
  `@basis/ui/fixtures`, `@basis/ui/testing`, `@basis/ui/mutator`, and the `@basis/ui/analytics` entry.
- [`packages/parallax`](packages/parallax): the Rust/WebAssembly analytics engine and React layer powering
  `@basis/ui/analytics` — virtualized `Grid`, `Pivot`, and fixed-income `Chart` (`line`, `area`, `bar`, `scatter`,
  `pie`/`donut`, `waterfall`, `heatmap`, `histogram`, tenor axis, events, compare) with CSV export.
- [`packages/showcase`](packages/showcase): fixed-income workbench demonstrating `@basis/ui` and `@basis/ui/analytics`
  (overview, blotter, positions, relative value, P&L explain, yield curves, bond detail, trade booking).
- [`packages/gallery`](packages/gallery): lightweight visual smoke gallery for `@basis/ui` components.
- [`packages/consumer`](packages/consumer): hand-configured consumer app verifying the documented setup.

## Docs

- [Getting started](packages/ui/README.md)
- [Design](docs/design.md)
- [Decisions](docs/decisions.md)

## License

The core uses MIT. Parallax keeps its Apache-2.0 license in the analytics directory.
