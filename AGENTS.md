# Agent guide

This repo is basis-ui (a placeholder name): the TypeScript packages a firm's React UIs are built on, `@basis/ui` and
its `@basis/ui/analytics` entry. It is the sibling of [basis](https://github.com/jacobragsdale/basis), whose APIs its apps call
through [the contract on basis's design
page](https://github.com/jacobragsdale/basis/blob/main/docs/design.md#what-a-ui-can-rely-on).
[docs/design.md](docs/design.md) is the map of the decisions and their reasons, and [docs/roadmap.md](docs/roadmap.md)
the phases, their steps, and the lanes that run at the same time. The code is a pnpm workspace run by Vite+'s `vp`:

- `packages/ui`: `@basis/ui`. Its [README](packages/ui/README.md) says how an app uses it, and its
  [CONTRIBUTING](packages/ui/CONTRIBUTING.md) how a component is added and the catalogue built.
- `packages/gallery`: `@basis/ui`'s gallery.
- `packages/example`: an example app on the app shell and a generated client.
- `packages/consumer`: an app configured by hand with exactly the README's lines, as ctzd writes its apps.
- `packages/parallax`: parallax, moved in with its history: its Rust crates and the `@basis/ui/analytics` source and build, whose
  [README](packages/parallax/README.md) says how an app uses it.
- `packages/parallax-demo`: parallax's demo, a React app using the analytics entry.
- `packages/create`: `@basis/create`, the template a UI repo is made from.
- `packages/showcase`: a fixed-income workbench made from the template as a firm's app is, with the data of the API it
  imagines written by `packages/showcase-data`.

## Working here

- basis-ui serves the firm's desktop apps alone, in Chrome and Edge on Citrix desktops: build, test and review nothing
  for a phone, a touch screen, Safari or WebKit.
- Before changing anything, read [the design's map](docs/design.md), then the page for the area you are changing (table
  below). A decision changes only when the maintainer says so, and its page changes in the same commit as the code.
- Work one roadmap step per branch and git worktree, named after the step's id, such as `1.3-app-shell`, and follow the
  roadmap's rules for working in parallel.
- Changes to `@basis/ui`'s preset land one pull request at a time.
- basis's contract is basis's to change. A UI that needs something new from an API asks for it there.
- A spike writes its result to `docs/spikes/NAME.md`: the versions it used, a yes or no for each question, and the
  fallback for each no.
- A step marked **(work)** needs the firm's environment. Hand it to the maintainer as the commands to run and what to
  send back.
- Write "the firm", never a firm's real name, and use placeholder names in examples. This repo is public.

## Which design page to read

| You are changing                                                                    | Read                                               |
| ----------------------------------------------------------------------------------- | -------------------------------------------------- |
| What the library is for, or an export ctzd uses                                     | [Scope](docs/design/scope.md)                      |
| `src/preset/lint*`, `suppressions.ts`, `dependencies.ts`, `orval*`, `src/api`       | [Toolchain and stack](docs/design/toolchain.md)    |
| The tasks: `verify*`, `sync*`, `upgrade*`, `scaffold*`, `docs*`; `packages/create`  | [Tasks and a UI repo](docs/design/tasks.md)        |
| `src/components`: a component, the data table, filters, saved views, board          | [Components](docs/design/components.md)            |
| `src/format`, `numbers`, `dates`, `securities`, `utils`, the inputs and form fields | [Numbers, dates and forms](docs/design/numbers.md) |
| `src/shell`, sidebar, shortcuts, user menu, `preferences*`, `head-script.ts`        | [The app shell](docs/design/shell.md)              |
| `src/theme`, `src/theming`, `src/styles`                                            | [The theme](docs/design/theme.md)                  |
| `src/fixtures`, `src/testing`, `shot*`, `fixture*`, `dev-*`, `packages/gallery`     | [Seeing the UI](docs/design/testing.md)            |
| `budget*`, `precompress.ts`, the template's Dockerfile                              | [Serving](docs/design/serving.md)                  |
| `packages/parallax`, `packages/parallax-demo`, a chart                              | [Parallax](docs/design/parallax.md)                |

Paths are `packages/ui`'s, and a bare file name is in `src/preset/` or `src/theme/`. [Decisions](docs/decisions.md)
lists each dated decision and each option decided against, and [the facts page](docs/design/facts.md) what they rest on
and what is not yet verified.

## Checks

```sh
vp install              # once per clone: installs dependencies and the commit hook (.vite-hooks/pre-commit)
vp run @basis/ui#build  # first, and after every change to @basis/ui: the gallery checks and tests against its build
vp check                # formatting, linting and type checking, docs included
vp run -r test          # every package's tests; the gallery's and parallax's browser tests run in Chromium
vp run -r build         # every package's build
```

`vp` is Vite+'s command: install it with `curl -fsSL https://vite.plus | bash`. The gallery's browser tests need the
Chromium that the preset's Playwright pins: `vp exec --filter @basis/ui playwright install chromium`. The commit hook
builds `@basis/ui`, then runs `vp staged` and `vp check`; it runs no tests while the MVP takes shape, so run the
fast unit tests yourself. CI runs `vp check` on every change, and each
package's tests and build when its paths change.

`@basis/parallax`'s TypeScript is checked by the root checks, as `@basis/ui`'s is. Its build and tests first build the
engine for the browser, which needs the Rust toolchain and the `wasm-bindgen` command that its `CONTRIBUTING.md` names;
Vite+ replays that build from its cache until the Rust changes, and the first one in a fresh clone takes minutes. Its
charts' end-to-end specs and screenshots run with `vp run @basis/parallax#charts-e2e`, its grid's with
`vp run @basis/parallax#grid-e2e`, and its pivot's with `vp run @basis/parallax#pivot-e2e`, in Docker, as its
`CONTRIBUTING.md` says. The gallery's screenshots and axe check run in the same Docker image with `vp run
@basis/gallery#shots`, and `--update` records them again. The demo runs the package's build, as an app does: its datasets come from
`vp run @basis/parallax-demo#data`, and its end-to-end specs and screenshots from `vp run @basis/parallax-demo#e2e`.

Parallax's Rust keeps its own checks, and the root checks skip it. Its `CONTRIBUTING.md` has them; in short:

```sh
cd packages/parallax
cargo fmt --all --check && cargo clippy --workspace --all-targets --locked && cargo test --workspace --locked
cargo test -p parallax-wasm --target wasm32-unknown-unknown --locked
```

On this machine, build Rust with `CARGO_BUILD_JOBS=1`: parallel rustc jobs run out of memory.
