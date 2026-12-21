# Agent guide

This repo is basis-ui (a placeholder name): the TypeScript packages a firm's React UIs are built on, `@basis/ui` and
its `@basis/ui/analytics` entry. It is the sibling of [basis](https://github.com/jacobragsdale/basis), whose APIs its apps
call. The workspace is managed by pnpm and Vite+'s `vp`:

- `packages/ui`: `@basis/ui` (Ink theme, core desktop components, app shell, formatting, `@basis/ui/markdown`,
  `@basis/ui/preset`, `@basis/ui/fixtures`, `@basis/ui/testing`, `@basis/ui/mutator`, and staged `@basis/ui/analytics`).
- `packages/parallax`: Rust/WASM analytics engine (`Grid`, `Pivot`, fixed-income `Chart`, CSV export) and its React layer.
  `vp run @basis/parallax#build` builds the WASM engine and stages `@basis/ui/analytics`.
- `packages/showcase`: fixed-income workbench using `@basis/ui` and `@basis/ui/analytics`, with every core component on
  its `/components` page.
- `packages/consumer`: hand-configured consumer app verifying the documented README setup.

## Working here

- basis-ui serves the firm's desktop apps alone, in Chrome and Edge on Citrix desktops: build, test and review nothing
  for a phone, a touch screen, Safari or WebKit.
- Write "the firm", never a firm's real name, and use placeholder names in examples. This repo is public.
- Ink is the only theme, edited directly in `packages/ui/src/styles/theme.css` (light at `:root`, dark at `.dark`).
- Parallax charts target fixed income (`line`, `area`, `bar`, `scatter`, `pie`, `waterfall`, `heatmap`, `histogram`,
  `tenor` axis, `events`, `compare`, `reverse_y`); stock/TA-Lib charting and XLSX export are intentionally out of scope.

## Checks

```sh
vp install                          # install dependencies and pre-commit hook
vp run @basis/ui#build              # build @basis/ui
CARGO_BUILD_JOBS=1 vp run @basis/parallax#build  # build WASM + @basis/parallax + stage @basis/ui/analytics
vp check                            # format, lint and typecheck across the workspace
vp run -r build                     # build all packages
vp run -r test                      # run all JS/TS unit and browser tests
```

Parallax's Rust crates keep their own Cargo checks:

```sh
cd packages/parallax
CARGO_BUILD_JOBS=1 cargo fmt --all --check
CARGO_BUILD_JOBS=1 cargo clippy --workspace --all-targets --locked -- -D warnings
CARGO_BUILD_JOBS=1 cargo test --workspace --locked
CARGO_BUILD_JOBS=1 cargo test -p parallax-wasm --target wasm32-unknown-unknown --locked
```

On this machine, build Rust with `CARGO_BUILD_JOBS=1`: parallel rustc jobs can run out of memory.
