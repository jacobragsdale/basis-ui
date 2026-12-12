# basis-ui

basis-ui is the TypeScript sibling of [basis](https://github.com/jacobragsdale/basis): the packages a firm's React UIs
are built on, `@basis/ui` and its `@basis/ui/analytics` entry, for a codebase that agents write and checks review. Its toolchain is
Vite+ at its strictest settings, and its apps call basis APIs through the contract on basis's design page. The name is a
placeholder.

`@basis/ui` holds the theme, the Vite+ preset, the app shell and the components, which [its gallery](packages/gallery)
shows, and [an example app](packages/example) calls an API through the shell and a generated client, and runs with no
API in `vp dev`'s fixture mode. A new UI repo starts from [`@basis/create`'s template](packages/create), with the
preset, `AppShell`, a sample API that fixture mode answers until `vp run client-pull` copies the app's own, the agent
files, the hooks, and a Dockerfile, the app's own, whose image serves the build; `vp run sync` keeps the framework's
files current, `vp run verify` fails when one is edited, and `vp run upgrade`, `doctor`, `review` and `docs` do the
rest. [The showcase](packages/showcase) is a fixed-income workbench made from the template, at a million rows. A
developer starts at [`@basis/ui`'s Getting started](packages/ui/README.md#getting-started). The design and the build
order:

- [The basis-ui design](docs/design.md): a map of the pages on the toolchain, the stack, the components, the theme,
  how agents see a UI, parallax in the browser, and why.
- [Decisions](docs/decisions.md): what was decided and decided against, when and why.
- [Roadmap](docs/roadmap.md): the phases, the steps in each, and which run at the same time.

[parallax](packages/parallax) moved into this repo with its history, from
[its own repo](https://github.com/jacobragsdale/parallax), at the start of the roadmap's phase 2.
Use `@basis/ui/analytics` for its grid, pivot and charts. The [demo](packages/parallax-demo)
loads them from that entry. `vp run @basis/parallax#build` builds the engine and stages its
worker beside the analytics entry. The published `@basis/parallax` package forwards old imports.

## License

The core uses MIT. Parallax keeps its Apache-2.0 license in the analytics directory.
