# The problem and the scope

Part of [the basis-ui design](../design.md). [The decisions](../decisions.md) give each decision's date and reason.

## The problem

The firm's UIs are Angular apps on an internal Angular component library, and their grids use DevExpress, which is
heavy, slow on large data and runs out of memory. The UIs are to be ported to React and written, like the rest of the
firm's code, by AI agents that people rarely read behind. Users work on Windows 11 Citrix desktops with no GPU, so WebGL
and WebGPU fail outright and Canvas 2D, rasterized on the CPU, is the drawing surface that works. Developers work on the
same desktops, on Windows and in WSL, with no admin rights assumed and no Docker. A UI lives in a repo of its own, apart
from the basis API it calls, and both deploy to the same AKS cluster. A custom sign-in system protects the UIs and
issues JWTs. The repos have no CI yet.

basis-ui is for the firm's desktop apps and nothing else, by the maintainer's decision of
[2026-12-04](../decisions.md#decided). The firm trades fixed income, with other asset classes possible later, and its
users sit at those Citrix desktops, in Chrome and Edge. No phone, touch screen, Safari or WebKit is supported, tested or
reviewed for: every component, test and page of docs costs each app's agent its reading and each change its review, so
the library holds only what a desk's app uses.

## The idea

basis-ui follows basis's rule: every rule is a check, and every check's failure says how to fix it. It differs in one
way, because its toolchain already exists: basis-ui uses Vite+ as VoidZero ships it, at its strictest settings, and adds
as little of its own as it can. The one addition to its linting is `@shadcn/lint`, because the design system's rules
have no built-in replacement. A UI repo's command is Vite+'s `vp`, and the verbs a developer knows from basis repos mean
the same thing here.

What basis-ui adds is the firm's design system: themes the library defines, each in light and dark, the components every
app needs, and every chart through parallax. Apps import the components and cannot restyle them, so every app looks and
behaves alike, and a fix reaches all of them in one upgrade.

## The packages

| Package           | What it is                                                                                                                                                                                      |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@basis/ui`       | The runtime and the toolchain: the theme, the React components, the app shell, the Vite+ preset with its tasks and lint configuration, fixture mode, the template, and the UI's skills and docs |
| `@basis/parallax` | The grid, pivot table and every chart, running in the browser                                                                                                                                   |

Both are published to the internal npm feed, from this repo, a pnpm workspace. They release together, under one version
and one tag, such as `v0.4.0`, and `@basis/parallax` depends on `@basis/ui` at exactly its own version. basis-ui's
version line is its own, apart from basis's: the two meet at the contract, not at a shared version.

## Consumers

Two kinds of repo build on basis-ui. A UI repo, [as its section says](tasks.md#a-ui-repo), comes from the template and
keeps its framework files in step with `vp run sync`. The second is [ctzd](https://github.com/jacobragsdale/ctzd), the
firm's platform for citizen developers, whose only UI is a React app on `@basis/ui` and `@basis/parallax` with a basis
API behind it, one repo and one container per app. ctzd writes every file in its apps itself and never runs `vp run
sync`, its pages import the components directly, and its agents take no screenshots: they trust lint, types and other
checks that read code.

ctzd uses this surface, and a change to any of it needs a note to ctzd:

- `basisPreset()` and `basisPlugins()`, the tsconfig and the styles entry, in a `vite.config.ts`, `tsconfig.json` and
  `styles.css` that ctzd writes with exactly the lines `packages/ui/README.md` shows;
- `BasisApp` with an anonymous sign-in, since ctzd's dashboards have no sign-in in their first version;
- the components, and `@basis/parallax`.

It also needs four things built for it (roadmap steps 1.14 to 1.16):

- a test setup that runs without a browser, beside `basisTest()`'s Playwright one, since citizen developers' laptops
  have no Chromium: `basisTest({ browser: false })` in happy-dom, with tests written through `@basis/ui/testing` and
  Vitest's browser API kept to `*.browser.test.ts` and `*.browser.test.tsx` files. `checkRoutes(routeTree)` there is
  ctzd's agents' look at every page, since they take no screenshots: one test per route, on the app's fixtures as
  fixture mode answers them, failing on a request nothing answers, an error the page reports, raises or logs, and
  axe's check;
- a machine-readable catalogue, `@basis/ui/catalogue.json`, which a test keeps current, of everything both packages export: each component's name,
  purpose, when to use it and what goes with it, its props, those it takes from Base UI among them, with their docs and defaults, its variants and one
  example per family; each hook and function with its signature; each type an entry names, with its fields, `LayoutInput`'s among them; each
  module; and each icon, by group. Every example compiles in an app, and every prop listed is checked against the component's own type. Parallax's entries are read from its
  source when the catalogue is built, so `@basis/ui` never depends on parallax; the two release together, so they match. ctzd turns it into its agents'
  reference, and `vp run docs NAME` prints one entry, as `vp run docs --search WORDS` finds one by its name, purpose or props, so an agent reads one
  entry rather than the whole file;
- a check in this repo that configuration written by hand from the README keeps working;
- lint and compiler errors that name the fix in their message, since in a ctzd app nobody reads the code.
