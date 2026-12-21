# Changing Parallax

[How Parallax is designed](docs/design.md) explains the engine and the rules its numbers follow.

## Build and test

You need [rustup](https://rustup.rs), which installs the pinned toolchain on first use, and `wasm-bindgen` and
`wasm-bindgen-test-runner` at the version in `Cargo.lock`, from
[its releases](https://github.com/wasm-bindgen/wasm-bindgen/releases). Set `CARGO_BUILD_JOBS=1` where memory is short.

From this folder:

```sh
cargo fmt --all --check
cargo clippy --workspace --all-targets --locked -- -D warnings
cargo test --workspace --locked
cargo test -p parallax-wasm --target wasm32-unknown-unknown --locked
cargo deny check licenses bans sources advisories
```

From anywhere in the repo:

```sh
vp run @basis/ui#build          # first: this package is type-checked against it
vp run @basis/parallax#build    # the engine and the React layer, staged into packages/ui/analytics
vp run @basis/parallax#test     # unit tests in Node, browser tests in Chromium
vp run @basis/parallax#proto    # the messages' TypeScript, after a change to a .proto file
```

## Making a change

- Write the test first. Prefer a comparison with DuckDB over a number worked out by hand.
- The package's own tests run its source. To see a change as an app does, build it and run the showcase's tests:
  `vp run @basis/showcase#test`.
- Commit the generated files that CI compares: `src/proto` and `wasm/parallax_wasm.d.ts`.
- Dependencies need a permissive licence, listed in `deny.toml`.
