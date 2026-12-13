# Roadmap

This roadmap is the build order for basis-ui: ten phases, 0 to 9, the steps in each, what each step needs first, and
when it is done. Steps in different lanes run at the same time. For the reasons behind each piece, see [the
design](design.md).
basis has [a roadmap of its own](https://github.com/jacobragsdale/basis/blob/main/docs/roadmap.md), and the two meet at
the contract (basis's step 2.5, which this roadmap's step 1.3 builds on) and the pilot (basis's step 2.8 and this
roadmap's step 3.2).

Steps marked **(work)** need the firm's environment: a Citrix desktop, the internal npm feed and Azure DevOps pipelines,
the AKS cluster, the sign-in system, or the Angular library and apps. They are the maintainer's to run or hand on, with
the exact commands to run and what to send back. Every other step runs here, and this repo's own CI runs on GitHub
Actions.

## Lanes

| Lane        | Builds                              | Phases        |
| ----------- | ----------------------------------- | ------------- |
| A. UI       | `@basis/ui`                         | 1, 3, 5, 6, 7 |
| B. Parallax | `@basis/parallax`                   | 2, 6, 7       |
| C. Ports    | the firm's Angular library and apps | 4             |

The critical path runs through lane A: the Vite+ and orval spikes, the workspace, the preset, the shell, fixture mode,
screenshots, the firm's components, the template, and the pilot. Parallax runs alongside phase 1 once the preset exists,
and the ports start at the firm as soon as the base components set the patterns. The eval's UI tasks run in basis's eval
lane, against this roadmap's pilot. Phase 6, demo readiness, runs in both lanes A and B at once, and splits each into
lanes of its own.

```mermaid
flowchart TD
  s01[0.1 Vite+] --> u2[1.2 preset]
  s02[0.2 orval] --> u3[1.3 app shell]
  s03[0.3 parallax alone] --> p3[2.3 browser source]
  s04[0.4 WSL screenshots, work] --> u6[1.6 screenshots]
  u1[1.1 workspace] --> u2
  u2 --> u3 --> u5[1.5 fixture mode] --> u6 --> u7[1.7 template and tasks] --> u8[1.8 releases] --> l1[3.1 pilot UI]
  u2 --> u4[1.4 theme and base components] --> c1[4.1 library port, work]
  u3 --> u10[1.10 firm components]
  u4 --> u10 --> u7
  p1 --> u10
  u3 --> u9[1.9 sign-in, work]
  u1 --> p1[2.1 move parallax] --> p2[2.2 delete the server] --> p3
  p2 --> p4[2.4 export in wasm]
  u2 --> p5[2.5 React foundation]
  p3 --> p5 --> p6[2.6 component families] --> p7[2.7 demo and release]
  p6 --> p8[2.8 fixed income]
  u3 --> u16[1.16 ctzd's surface]
  u2 --> u14[1.14 tests without a browser]
  u10 --> u15[1.15 component catalogue]
  u10 --> u12[1.12 numbers as doubles] --> u13[1.13 display formats]
  p8 --> u12
  l1 --> l2[3.2 pilot in QA, work]
  l2 --> c2[4.2 app ports, work]
  c1 --> c2
  p7 --> c2
  l2 --> g[5 upkeep]
  u15 --> d6[6 demo readiness]
  p8 --> d6
```

## Rules for working in parallel

1. Each step is one branch and one git worktree, named after its id, such as `1.3-app-shell`, and merges to `main`
   through a pull request whose CI is green.
2. Changes to the preset in `@basis/ui` land one pull request at a time, since every app and parallax build on it.
3. Steps in the same package split by module or component family, so that two agents never edit the same files.
4. A step ends with the repo's checks green and its docs updated. A spike ends with its written result in
   `docs/spikes/`.
5. A step marked **(work)** goes to the maintainer as a list of commands to run and what to send back.

## Phase 0: spikes

Every spike runs at once. Each writes `docs/spikes/NAME.md` with the versions it used, a yes or no for each question,
and the fallback for each no.

1. **0.1 Vite+.** Create a React app with `vp create` and answer:
   - which of Oxlint's rules conflict at the design's strictest settings, and which one of each pair to turn off;
   - whether type-aware Oxlint and tsdown's declaration files work on the TypeScript 7.1 beta;
   - whether the React Compiler's `panicThreshold: "all_errors"` fails a build on a component that breaks its rules;
   - whether Oxlint has `no-restricted-imports` and `no-restricted-globals` built in;
   - whether a preset spread into `vite.config.ts` can add `vp run` tasks, and whether `vp create` accepts a template
     from a package;
   - whether Vite+'s hooks install on a fresh clone through `prepare`;
   - whether `@shadcn/lint` runs under `vp lint` through `lint.jsPlugins`, finds components imported from a package
     and the theme in that package's CSS, and whether a token declared in an app's CSS still hides the package's tokens;
   - whether removing Tailwind's palette and blur utilities makes `no-unknown-classes` reject them, and whether `dark:`
     variants can be made a lint error;
   - whether TanStack Form and TanStack Table v9 build under `panicThreshold: "all_errors"`.

   **(work)** On a Citrix desktop, on Windows and in WSL: install `vp` without admin rights, run `vp install` from the
   internal npm feed, and install the hooks on a fresh clone. Done when the result names the exact Oxlint configuration,
   as the preset step 1.2 starts from.

2. **0.2 orval.** Write a FastAPI app with strict models, operation ids taken from handler names, a list endpoint and an
   endpoint that returns Arrow. Generate its client with orval while TypeScript 7 is installed, and check for Zod 4
   schemas that drop unknown fields, TanStack Query v5 hooks, MSW 3 handlers, and a binary response for the Arrow
   endpoint. Done when the result holds the orval configuration step 1.3 uses, and its sample `openapi.json` stands in
   for basis's until basis's step 2.5 publishes one.
3. **0.3 Parallax alone.** Load Arrow bytes into parallax's worker with no server, build `parallax-export` for wasm32
   with rust_xlsxwriter's in-memory mode and save an xlsx from the browser, and measure the largest table that loads and
   pivots within the existing budgets in headless Chromium with software rendering. Measure, too, how long a page with
   one small chart takes to download and compile the wasm and draw the chart. **(work)** Repeat both measurements on a
   Citrix desktop. Done when the result states the row limit and the first chart's time.
4. **0.4 WSL screenshots (work).** Screenshot the same page with the same pinned Playwright Chromium and bundled fonts
   in WSL on two Citrix desktops, and compare. Done when the result says whether baselines made on one desktop hold on
   another.

## Phase 1: @basis/ui

Lane A. Steps 1.3 and 1.4 run at once, and so do 1.8 and 1.9. Steps 1.12 to 1.16 come from ctzd becoming basis-ui's
second consumer on 2026-11-07: 1.12 and 1.13 wait on basis's contract, and 1.14 to 1.16 run at once.

1. **1.1 Workspace.** Set up `packages/ui` in a pnpm workspace, with GitHub Actions CI that runs only the jobs whose
   paths changed, and this repo's own hooks. Done when an empty package passes CI.
2. **1.2 Preset.** Add the Vite+ preset from spike 0.1, as a function that an app's `vite.config.ts` spreads in: the
   Oxlint and Oxfmt configuration with `@shadcn/lint`, the strict tsconfig, the React Compiler with its
   `panicThreshold`, the `vp run` task slots, the library build with tsdown, and Vitest's browser mode with the
   Playwright provider. Needs 1.1 and spike 0.1.
3. **1.3 App shell.** Add TanStack Router and Query; spike 0.2's orval preset and custom fetch, which attaches the JWT;
   a sign-in adapter interface with a fake for tests; error display that reads RFC 9457 problem details; telemetry; and
   the restricted imports and globals that keep feature code on the generated client. Needs 1.2 and spike 0.2.
4. **1.4 Theme and base components.** First the theme, as the design describes it: the ramp generator and its inputs,
   the semantic tokens in both modes, the two densities, the mode and density cookie with the script that applies it
   before the first paint, and the theme's checks. Then the gallery app, with its screenshots in both modes and both
   densities and the axe check. Then shadcn's components on Base UI, one family per agent at once (forms and inputs,
   overlays and menus, navigation and layout, feedback and display), each with its `no-restyle` contract and its gallery
   page. They set the patterns the library port follows. Needs 1.2. The gallery is built in both modes and densities;
   its screenshots' baselines and the axe check came in step 6.2a.
5. **1.5 Fixture mode.** Fixture mode answers from the records in `.fixtures/`, then the synthetic responses in
   `fixtures/`, then orval's MSW handlers. Records and fixtures share basis-ui's record format, which `@basis/ui` ships
   as a JSON Schema for basis's `basis records export` (its step 4.2) to write. `vp dev` starts the app on fixtures on
   a free port per worktree. Needs 1.3.
6. **1.6 Screenshots.** Add `vp run shot ROUTE`, writing a screenshot, the accessibility tree and the console errors.
   Visual baselines are made and compared in WSL only, per spike 0.4, and `vp run check-full` says so on Windows. Add
   the skill for driving an app with Playwright CLI. Needs 1.5 and spike 0.4. `vp run shot` and the skill are built;
   the visual baselines wait for end-to-end tests to return. Open for the maintainer's review: the axe check that the
   design has each shot run, failing on a violation, is not built, since it adds `axe-core` as a new dependency; it
   comes back with the end-to-end tests and gates.
7. **1.7 Template and tasks.** Add the UI repo template as an `@basis/create` package, which `vp create @basis:app`
   reads from a registry, per spike 0.1, with:
   - its managed-file headers and drift check;
   - the `AGENTS.md` block, and the skills with their `.claude/skills/` copy;
   - Vite+'s hooks installed from `prepare`, with a commit hook that runs `vp staged`, `vp check` and `vp test`, since
     Vite+ scaffolds only `vp staged`;
   - a `.gitignore` that names `.fixtures/`, whose records hold client data;
   - the Dockerfile serving the built files, and `azure-pipelines.yml` with a `vp run check-full` stage ready for when
     CI exists;
   - the tasks `client-pull`, `review`, `sync`, `upgrade`, `doctor` and `docs`.

   Needs 1.6 and 1.10. Done when a generated UI repo passes `vp run check-full` in WSL, `vp dev` serves its fixture
   pages, and its image serves the build.
   The template is built and checked here, outside the workspace, against the packed tarballs: `vp run check-full`
   passes, `vp dev` serves its pages in fixture mode, and its Caddy image serves the build with br and gzip, the hashed
   assets immutable, every other path `no-cache`, a missing asset a 404 never cached, and index.html for the app's
   routes. The template ships a sample API, basis's example document with its generated client and fixtures, so the
   shell's home page and two pages calling the API show data in fixture mode before an app has an API, and its
   `AGENTS.md` says how to replace it with `vp run client-pull`. The tasks are built, each failure one `ERROR` line
   ending with its fix: `vp run sync` writes the framework's files from the installed `@basis/ui`, each opening with
   basis-ui's marker, and removes those an earlier version wrote; `vp run check-full` runs `vp run sync --check` first,
   and ends by recording the commit it passed on; `vp run review` prints a pull request's summary for a checked commit;
   `vp run doctor` checks git, the hooks, the installed versions, Playwright's Chromium and `BASIS_API_URL`; `vp run
   docs` lists and prints the installed READMEs' sections; and `vp run upgrade` moves `@basis/ui` and `@basis/parallax`
   to the feed's latest release, or a named one, then syncs and checks. Each ran in a generated repo outside the
   workspace, upgrade against a throwaway local registry; the push hook, which runs `vp run check-full`, has never run
   on a push. `vp create @basis:app` gave way in Phase 7 to `vp dlx @basis/create`, which runs from a tarball until
   the registry of 1.8. Not yet: `check-full` in WSL and on Windows; screenshot
   diffs in `review`, which wait for the visual baselines of 1.6; and the pipeline, which has never run. Decided by the
   orchestrator on 2026-11-07, open for the maintainer's review: pnpm 12 installs a package only once its release is
   `minimumReleaseAge` old, so the app's `pnpm-workspace.yaml` is a framework file whose `minimumReleaseAgeExclude`
   names `@basis/*`, which `vp run sync` keeps in every repo: public packages keep the cooldown, and basis-ui's own
   releases install the day they are out. Not yet checked against a registry: that pnpm then adds no exclusion per
   version on `vp run upgrade`, which the drift check would report.

8. **1.8 Releases.** One tag releases every package, `@basis/create` included, at one version. **(work)** Publish to
   the internal npm feed through Azure DevOps. Needs 1.7. Done when `v0.1.0` installs from git here and from the
   internal feed at the firm.
9. **1.9 Sign-in (work).** Write the adapter for the firm's sign-in system, against the interface from step 1.3. Needs
   1.3.
10. **1.10 Firm components.** Build the components shadcn does not have, one group per agent at once:
    - numbers and dates: the display components, the TypeScript formatter tested against fixtures written by parallax's
      Rust formatter, the number inputs, the as-of date picker and the date ranges;
    - forms: fields bound to orval's Zod schemas, the unsaved-changes guard and typed confirmation, and errors placed on
      the fields a 422's `errors` names, as basis's contract gives them;
    - data: `DataTable` with its row cap, the entity picker, and file import;
    - the shell's parts: sidebar, breadcrumbs, user menu, environment banner, command palette, filter bar, saved views,
      split panes and shortcuts;
    - query states, `Sparkline` and the in-cell bar.

    Each has its gallery page. Needs 1.3, 1.4, and 2.1 for the formatter's fixtures. On 2026-11-08 the shell's parts
    were built but for the filter bar, saved views and split panes: `AppShell`, with the sidebar, breadcrumbs and
    command palette built from routes' `staticData`, the environment banner, the user menu and the shortcut registry
    with its `?` list, used and tested by the example app; t1b built `Sparkline`, `CellBar` and `QueryState`. The
    filter bar was built in step 6.7.2, saved views in 6.6.3, the forms' unsaved-changes guard and typed confirmation
    in 6.7.6, and split panes, as `MasterDetail`, in 8.3.

11. **1.11 Utilities.** Build the four modules the design's Utilities section lists, two agents at once: `dates`, with
    the SIFMA calendar first since the firm trades US fixed income, then the NYSE's and TARGET2's, alongside
    `securities`; then `numbers` and `utils`. `Decimal` is checked against fixtures Python's `decimal` module writes,
    and each calendar against its published holidays. The imports they replace are added to the preset's
    `no-restricted-imports` in a pull request of its own. Needs 1.2.

12. **1.12 Numbers as doubles.** Bring `@basis/ui` to the design's [Numbers](design/numbers.md#numbers) rule:
    - `Num`, `Money`, `Pct`, `Bps`, `Price32` and `DataTable`'s number columns take a number, and the decimal-string
      path for API values goes;
    - `Decimal` and its tests against Python's `decimal` go, by the maintainer's choice on 2026-11-07, since no API value needs one;
    - `AmountInput` and its schema return a number: the text is parsed exactly, by moving the decimal point by its suffix's power of ten, then converted.

    In a pull request of its own, as every preset change is, the preset rejects `toFixed`, `toPrecision`, `toLocaleString`, `Math.round` and `Intl.NumberFormat` in app code, each error naming the component to use, and for `Math.round` also `Math.floor` and `Math.trunc` for integers that are not shown. The
    example app's pinned `openapi.json`, fixtures and pages move to basis's float64 contract, along with the
    service-error problem types basis added since the pin. Needs basis's step 2.11 and 2.8.3. Done when no API value
    in the example app is a string of digits and the lint's errors have tests. Built on 2026-11-08, the lint included
    (`eslint/no-restricted-properties`, tested through `packages/consumer`, with `numberText` for numbers in text):
    the components, DataTable, AmountInput and `amountSchema` take and give numbers, `Decimal` is deleted (32nds, tick
    rounding and shares work on exact BigInt digits inside), and the example app runs on basis's float64 document.

13. **1.13 Display formats.** Read the `basis.format` object the design describes:
    - one TypeScript type, shared by `@basis/ui` and parallax, read from an Arrow field's metadata and from
      `x-basis-format` in the API's document;
    - the number components and `DataTable` take it;
    - parallax's grid, pivot and charts format a column by its metadata unless a layout sets a format.

    The example app shows a dataset whose columns format themselves. Needs 1.12, and basis's step 2.13 for real
    metadata; until then the tests write it into their Arrow. Built on 2026-11-08: parallax keeps Arrow field metadata
    and resolves `basis.format` as each column's default format (`parallax-protocol`'s `display`); `@basis/ui` has
    `DisplayFormat`, `readDisplayFormat` and `Formatted`, `DataTable` columns take `format`, and `client-pull` writes
    `displayFormats` from `x-basis-format`; the example's bond page shows its coupon schedule by the Arrow's formats.

14. **1.14 Tests without a browser.** Add a Vitest setup beside `basisTest()`'s Playwright one, for laptops with no
    Chromium, in a DOM implemented in Node. The DOM library is chosen by measuring the gallery's component tests in
    it, and mirrored like the other large packages. `@basis/ui`'s components render and their interactions run there.
    Parallax's components need a canvas and a worker, so under it they render their text alternative and say that
    their pixels need a browser. Done when the example app's tests pass in both setups. Needs 1.2. Built on 2026-11-08:
    happy-dom (it and jsdom both passed Base UI's Dialog, Select, Combobox, Tabs and DataTable; happy-dom ran faster
    with far fewer dependencies), `basisTest({ browser: false })` or `BASIS_TEST_DOM=node`, `@basis/ui/testing`
    (Testing Library, `renderApp`, `mockApi`), and the lint rule that keeps Vitest's browser API in
    `*.browser.test.tsx` files (t18's decision); the example's page tests pass in both runs, CI running the Node one.

15. **1.15 Component catalogue.** `vp run @basis/ui#catalogue` writes a JSON catalogue of every exported component,
    from the source's types and doc comments: its name, what it is for, its props with their types and docs, its
    variants, and one example per family. The catalogue ships in the package, and a test fails when it is stale, when
    a component lacks a purpose or a family an example, or when an example does not type-check. Needs 1.10. Built:
    `catalogue.json`, read by `src/catalogue/` with oxc's parser, 328 components in 74 families and 94 icons, as of
    2026-11-09, each example type-checked in `packages/consumer`.

16. **1.16 ctzd's surface.** Keep working what the design's [Consumers](design/scope.md#consumers) section says ctzd uses:
    - a test app in this repo whose `vite.config.ts`, `tsconfig.json` and `styles.css` are exactly the lines
      `packages/ui/README.md` shows, checked, tested and built in CI (built: `packages/consumer`, held to the README by
      `@basis/ui`'s `readme-config` test);
    - an anonymous sign-in for `BasisApp` (built: `anonymousSignIn()`);
    - a test for each error the preset adds, and for the React Compiler's bail-outs, that the message names its fix
      (built: `tests/preset-errors.test.ts` lints a probe in `packages/consumer`, and `basisPlugins()` wraps the
      compiler so each bail-out opens with an `ERROR` line naming the fix, which `tests/compiler-fixes.test.ts` checks
      in a real build).

    Needs 1.3. Until 1.8 publishes the packages, ctzd installs them from tarballs that `~/dev/basis-ui-dist/pack.sh`
    packs from `main` on the build host.

## Phase 2: parallax in the browser

Lane B. Needs step 1.1 to move in, spike 0.3 for the browser source, and step 1.2 for the React layer. It runs alongside
phase 1.

1. **2.1 Move parallax.** Bring parallax into `packages/parallax` with its history. Its Rust and wasm builds run in CI
   only when its paths change.
2. **2.2 Delete the server.** Remove `parallax-server`, `parallax-sources`, the client's server paths, the registry,
   `/copy` and `/export`, and CI's database containers. Done when the engine, session and protocol tests pass, the
   DuckDB comparisons included.
3. **2.3 Browser source.** Load Arrow bytes from the app, which passes in its load status, and enforce the row limit
   from spike 0.3 with a clear error. Needs 2.2 and spike 0.3.
4. **2.4 Export in wasm.** Move xlsx and CSV export into the wasm build, as spike 0.3 found it works. Needs 2.2, and
   runs alongside 2.3.
5. **2.5 React foundation.** Add the provider, the worker connection and the hooks every component uses. Needs 2.3 and
   1.2.
6. **2.6 Component families.** Port four families at once, one agent each:
   - the grid, with its filters, toolbar, menus and column tools;
   - the pivot, with its group menu and field list;
   - charts, with technical-analysis panes and drawings, the small-data `Chart` API, the text alternative for screen
     readers, and colours read from the theme's tokens;
   - the shared pieces.

   Each family's existing Playwright specs and pixel baselines are rewritten for React. Needs 2.5.

7. **2.7 Demo and release.** Rebuild the demo as a React app on `@basis/ui` with fixture data, with its screenshot tests
   at threshold 0, and delete the Angular layer. Release `@basis/parallax` with the next basis-ui version, which step
   1.8's releases make. Needs 2.4 and 2.6. The demo and the deletion are done: the demo is `packages/parallax-demo`,
   and [the design](design/parallax.md#analytics-in-basisui) records what was removed.
8. **2.8 Fixed income.** Seven additions that fit parallax's charts to the firm's desks, from a study of what Aladdin,
   PORT, Yield Book, FactSet, BarraOne, ICE and Marquee show fixed-income portfolio managers and traders. Analytics stay
   in the API, which sends them as columns: curve fits, key-rate durations, scenario P&L and attribution. Parallax
   draws columns, and live updates stay deferred. Needs the charts of 2.6, and runs alongside its other families and
   2.7.

   The additions land one pull request each, in the order below, each on a branch and worktree named after its id. A
   step that needs an earlier one's code branches from that step's branch until it merges. They follow four rules:
   - **Layouts.** Changes are additive and stay at version 2. A new field defaults to what its absence meant and is
     left out of a layout written without it, so the committed fixtures read every layout as before, and a reader that
     lacks the field refuses a layout that sets it, as `deny_unknown_fields` already makes it do. Layouts that set the new fields go in `tests/fixtures/layouts-2.8.json`, which only the React layer reads.
   - **Frames.** A change to frames keeps the native and wasm transcript fingerprints in step.
   - **Data.** `parallax-datagen` writes the data the new views draw, as deterministically as its other datasets:
     `bonds`, a row per bond with its CUSIP, issuer, sector, rating, coupon, maturity, tenor bucket, duration, yield,
     spread, the fitted curve's spread at its duration, DV01 and par; `curves`, Treasury curves on several dates with
     each point's change in basis points; and `attribution`, P&L explained by factor.
   - **Screenshots.** Each new view is a card on a fixed-income page of the charts' end-to-end harness, with its specs
     beside the others in `tests/e2e/charts/` and its screenshots in light and dark at threshold 0.

   The steps:
   1. **2.8.1 Scatter points** (`2.8-scatter-points`). A scatter with at most 5,000 rows in the range shown draws each
      row as a dot; past that, it stays a density. This is the relative-value view, rich or cheap to a curve.
      - Layout: `size`, a numeric column whose magnitude sets each dot's area, such as DV01 or par; `id`, the column
        naming each dot, such as the CUSIP, which titles its tooltip and is what a click selects; `tooltip`, more
        columns the tooltip lists; and `fit`, a column holding the API's fitted curve at each row's x, drawn as a line
        per series. `series` colours the dots and names them in the legend.
      - Engine and session (`chart.rs` in each): `ChartData::Points` below the cap, the points' batch with every value
        as the engine's text and the id as exact JSON, sizes as shares of the largest magnitude in the whole chart so
        that zooming keeps a dot's size, and the fit reduced with M4 in both forms.
      - React: the points' model and painter, hit-testing to the nearest dot, the tooltip, selection through
        `onSelect` with the id column and value, and the text alternative.
      - Tests:
        - Rust: the cap in both directions, the sizes, the frame's texts, and M4's guarantee for the fit line. The
          transcript's scatter becomes points, so both fingerprints change.
        - Unit: the model and hit-testing.
        - Browser: hover and click.
        - End-to-end: a rich/cheap card over `bonds`, with spread against duration, coloured by sector, sized by DV01,
          and the fitted curve. Its specs hover and select a bond.
   2. **2.8.2 Tenor and rating order** (`2.8-orders`). Text keys sort alphabetically, so a DV01 ladder reads `10Y, 1Y,
      20Y, 2Y` and ratings put `A` ahead of `AA`.
      - Layout: `orders` sets a text column's order by name: `"tenor"`, by length, read as `@basis/ui/dates` reads a
        tenor; `"rating"`, best first, on S&P's and Fitch's scale and Moody's; `{"values": [...]}`, as listed; or
        `{"by": "column"}`, by another column's smallest value among a key's rows. Keys an order cannot place come
        after the rest in text order, and nulls last.
      - Where orders apply: group keys at every level, column pivots, flat and detail sorts, a chart's series, and the
        categories of bars, heatmaps and pies. Filters still compare text.
      - The tenor axis: `axis: "tenor"` places an x column of tenors, as text such as `3M` or as years, with the
        engine's ticks labelled `3M` to `30Y`. `tenor_spacing: "even"`, the default, puts the curve's standard tenors
        one step apart and places a value between them by length; `"length"` places it by its length in years.
      - Engine (`dictionary.rs`, `view.rs` and `chart.rs`): ranks per dictionary code for each ordered column, refreshed
        as loads intern strings or change the column an order reads.
      - Tests:
        - Rust: each order, at every level and in column pivots, with top-N's "Other" and nulls; reloads keep the
          order; DuckDB as the oracle, with each order written as an `ORDER BY` expression; tenors read as
          `@basis/ui/dates` reads them, on its test cases; the tenor axis's positions and ticks.
        - Unit: the layout schema.
        - End-to-end: a DV01 ladder card by tenor bucket, and exposure by rating.
   3. **2.8.3 Basis points, 32nds and par amounts** (`2.8-formats`). `@basis/ui`'s `Bps` shows 0.0025 as `25 bp` and
      `Price32` a Treasury price as `99-16+`, but the grid shows 0.0025 and 99.515625, which breaks the design's rule
      that a number reads the same in a card as in the grid. Bond markets write `M` for thousands, yet parallax writes
      `5.0M` for $5 million.
      - Layout: `LayoutFormat` gains `bps`, a rate written in basis points with ` bp` from the fraction it arrives as,
        the only unit rates have (0.0025 is `25 bp`); `thirty_seconds`, a price in 32nds to its finest step (`"thirty_seconds"`, `"halves"`,
        `"quarters"` or `"eighths"`); and `suffixes: "par"`, which writes K/M/B abbreviations as `M`, `MM` and `BN`,
        the suffixes `AmountInput` reads in par style.
      - Code: the Rust formatter (`format.rs`) and its fixtures; `@basis/ui`'s TypeScript port (`format/format.ts`), with
        `Bps` and `Price32` written through it, so that the two agree by construction; parallax's layout schema; value
        axes labelled in the plotted column's format; and the Excel export's number formats, with a Notes sheet line
        for what Excel cannot show, such as 32nds.
      - Tests:
        - Fixtures: the formatter's fixtures gain a group per new format, and `@basis/ui`'s test runs the 2,192 cases
          and the new ones. Every case of those formats reads the same through `Bps` and `Price32`.
        - Rust: exact arithmetic for basis points and for rounding to 256ths, half away from zero, at doubles next to
          each step's midpoint.
        - Export: the read-back tests.
        - End-to-end: the formats on the fixed-income cards' tooltips and axes.
   4. **2.8.4 The SIFMA trading axis** (`2.8-sifma-axis`). The trading axis knows only the NYSE's calendar and its 09:30
      to 16:00 session, while `@basis/ui`'s date pickers default to SIFMA's. Bond markets close on Columbus Day and
      Veterans Day, SIFMA recommends 2 p.m. early closes, and Treasuries trade electronically almost around the clock.
      - Layout: `axis: "trading"` takes `calendar: "nyse" | "sifma"`, NYSE by default as before, and `session: {opens,
        closes}`, the calendar's regular session by default. A session that opens later in the day than it closes
        opens the evening before.
      - Engine (`calendar.rs`): SIFMA's rules and dated exceptions, ported from `@basis/ui/dates`. An early close
        shortens its day on the axis, so closed time still takes no space.
      - Tests:
        - Rust: the SIFMA calendar against the schedules SIFMA published, the same fixture file `@basis/ui/dates` is
          tested against, with the disputes between SIFMA's sources moved into that file so both tests read one list.
          The Rust also writes each year's closes and early closes from 1996 to 2050 to a fixture, which
          `@basis/ui`'s tests check its SIFMA calendar against, as they check the NYSE's, so the two can't disagree
          past the published years.
        - Axis: positions across early closes, an evening session's open, and daylight-saving changes.
        - End-to-end: a 10-year yield on SIFMA's days over October and November, and an intraday card through
          Thanksgiving's early close.
   5. **2.8.5 Waterfall** (`2.8-waterfall`). Attribution and P&L explain.
      - Layout: `kind: "waterfall"` draws the layout's grouped view: each group's bar floats from the running total
        before it to the one after, rising bars in the gain colour and falling ones in the loss colour, joined by
        connectors and ending in a total bar.
      - Engine (`aggregate.rs` and `view.rs`): `show_as: "running_total"`, Excel's "Running Total In": among siblings
        in their order, from exact sums, for sums and counts only. A waterfall adds it for its first measure.
      - Labels: each bar's value and the total are the engine's text.
      - Tests:
        - Rust: running totals against DuckDB's window sums, after reloads as a diff too, and refused for aggregates
          that do not add.
        - Unit: the model.
        - End-to-end: a P&L explain card over `attribution`, where a click selects a factor.
   6. **2.8.6 Yield curves with a change pane** (`2.8-curve-change`). Curves for several dates as lines, with the
      change in basis points as bars below, on the same tenor axis. Needs 2.8.2's tenor axis.
      - Layout: `panes`, a list of panes under the plot, each with its columns, `line` or `bar`, and a title. They
        share the x axis, the crosshair and zoom, as the indicators' panes do, which they generalise to any value
        axis. A series with no values in a pane is left out of it.
      - Code: `model-panes.ts` in React, and the session's frames for pane columns.
      - Tests:
        - Rust: the frame.
        - Unit: the panes' model.
        - End-to-end: a card of three dates' curves with the change below, and a crosshair spec across the panes.
   7. **2.8.7 Reversed axis and the rising colour** (`2.8-reversed-axis`). A rising yield is a loss to a long position.
      - Layout: `reverse_y`, `reverse_y_right` and a pane's `reverse` turn an axis upside down. `rising: "gain" |
        "loss"` says which colour a rise takes: candles, OHLC bars, volume, MACD's histogram, change bars and waterfall
        steps.
      - Tests:
        - Unit: the model, and drawings, zoom and brushing on a reversed axis.
        - End-to-end: a yield chart drawn reversed.

   Each step updates parallax's design page and its README's API table as it builds. Done when the seven are merged.

## Phase 3: the pilot

Lane A, with basis's lane B.

1. **3.1 Pilot UI.** Create a pilot UI repo from the template, pull basis's pilot API's `openapi.json` with `vp run
   client-pull`, and build a page of each kind, including a parallax page once step 2.7 is done. Needs 1.8 and basis's
   step 2.7.
2. **3.2 Pilot in QA (work).** Deploy the pilot UI and basis's pilot API to QA through their generated pipelines, behind
   one host if basis's spike 0.4 allows it. Basis's eval lane adds UI tasks and runs them against the pilot. Needs 3.1
   and basis's step 2.8. Done when the UI reaches QA in one pipeline run and the loop time is recorded against the
   hook's one-minute budget.

## Phase 4: the Angular library and apps

Lane C (work).

1. **4.1 Library port.** Inventory the Angular library, then port one component family per agent at once. Each family is
   compared by screenshot with its Angular original on the same fixture. Needs 1.4.
2. **4.2 App ports.** Port one app per agent, all at once. Needs step 3.2, the component families from 4.1 that each app
   uses, and step 2.7 for apps with grids or charts. For each app:
   1. Create fixtures for every API call the app makes.
   2. Screenshot every route of the Angular app on those fixtures.
   3. Port the app to a basis-ui repo. An app whose backend is an existing service keeps that service: `vp run
      client-pull` takes its OpenAPI document, or a hand-written one if the service has none.
   4. Compare screenshots with a tolerance, and run the same role-based Playwright specs against both versions.
   5. Keep a `PORTING.md` log, as optim's port skill does, and cut over when the screenshots and specs match.

   No app ever mixes Angular and React.

## Phase 5: upkeep

Lane A. Needs step 3.2.

1. **5.1 Cleanup.** Add a golden-principles file to the synced files, and a scheduled cleanup agent that opens
   refactoring pull requests against it, each gated by the screenshot tests.
2. **5.2 Tuning by eval.** Every release runs the eval's UI tasks. An error message, skill or doc page changes only when
   the eval shows the change helps.
3. **5.3 TypeScript 7.1.** Pin TypeScript 7.1 stable in every package and the template, if a release has not already
   done it.
4. **5.4 CI (work).** When the firm builds CI, turn on the generated pipeline's `vp run check-full` stage, and add a
   branch policy on `main` that requires it.

## Phase 6: demo readiness

Lanes A and B. This phase takes basis-ui from "the checks are green" to a demo for both the people who build the
firm's UIs and the people who use them: a fixed-income workbench, made from the template as any app is, with a
blotter of 1,000,000 trades and a pivot over 1,000,000 positions that run fast on a Citrix desktop with no GPU. It
comes from a review of the whole repo on 2026-11-09, and carries out the decisions the maintainer made that day, which
[the design](design.md) records. [PLAN.md](../PLAN.md) holds each step's detail, its findings, its targets and its
measurements, until the phase is done, then is deleted; this section is the summary.

On 2026-11-11 the maintainer limited screenshots: parallax's suites keep baselines in the default theme alone, with at
most one more for each other theme in each suite, a new feature gets a baseline only where a test of the paint model
or the DOM cannot hold it, and a step records only the specs its change touches. The gallery keeps about a dozen
whole-page baselines.

By the maintainer's choice on 2026-11-09, Phase 6's steps push straight to `main`, after a fetch, a rebase onto
`origin/main` and the checks, rather than merging through a pull request. Every other rule for working in parallel
holds: a branch and worktree per step, named after its id, and the preset's changes one at a time, so the steps of 6.8
run in order.

Steps 6.1 and 6.2 run at once, then 6.3, 6.4, 6.5 and 6.8, each in a lane of its own:

| Lane       | Builds                                                 | Steps    |
| ---------- | ------------------------------------------------------ | -------- |
| Rust       | parallax's engine, in `packages/parallax/crates/`      | 6.3      |
| Grid       | parallax's TypeScript, in `src/grid/` and `src/chart/` | 6.4, 6.6 |
| Theme      | `@basis/ui`'s theme, then parallax's                   | 6.5      |
| Components | `@basis/ui`'s components and shell                     | 6.7      |
| Preset     | `@basis/ui`'s preset and catalogue                     | 6.8      |

Step 6.6 waits for 6.3 and 6.4, since it edits the painter and reads the engine's statistics, and for 6.5's scales. The
showcase comes last on purpose: an agent builds it with only the shipped tools, and each place it stumbles becomes a
fix in 6.8.

```mermaid
flowchart TD
  d[6.0 decisions and true docs] --> f[6.1 defects]
  d --> g[6.2 gates that see]
  g --> e[6.3 engine at 1M rows]
  g --> c[6.4 canvas on Citrix]
  g --> t[6.5 themes]
  f --> k[6.8 agent's toolbelt]
  e --> r[6.6 grid features]
  c --> r
  t --> r
  t --> p[6.7 components for real apps]
  r --> s[6.9 showcase]
  p --> s
  k --> s
  s --> v[6.10 Citrix validation, work]
```

0. **6.0 Decisions and true docs** (`6.0-decisions`). The design records the decisions of 2026-11-09, this phase joins
   the roadmap, and each line of the docs that claimed something not built says so, with the step that builds it.
   Built on 2026-11-09: the design's theme, toolchain and parallax sections, "Decided against", the facts and "Not yet
   verified" carry the decisions; the design, the roadmap, `@basis/ui`'s README and parallax's design and theming pages
   mark what is not built as "not yet", with its step.
1. **6.1 Defects.** Four branches at once, one per package area, each fix a failing test first: `@basis/ui`'s
   components (`6.1a-component-defects`), the preset's tasks (`6.1b-task-defects`, which lands before 6.8 starts),
   parallax's TypeScript (`6.1c-parallax-defects`) and parallax's Rust (`6.1d-engine-defects`). 6.1d built on
   2026-11-09: a reload's old rows stay only until the open views that need them apply them, and a decimal or
   timestamp too large to load is refused as an overflow. 6.1a built on 2026-11-09: the shell is one column under its
   banner and takes the gallery's preferences, the pickers count from today as they open, a table reports its
   selection's ids again on new data, plain keys yield to controls and dialogs, and bad data shows `—`. 6.1b built on
   2026-11-09: `vp run shot` uses only its own app's `vp dev`, shows its output and waits on no idle network,
   `check-full` checks the fixtures and builds, `sync` removes only what it retired, and the example passes its check.
   6.1c built on 2026-11-09: a layout update at rest waits for its answer, a grid shows its last row whole, keeps the
   rows on screen over a late frame and the focus above its totals, and says when its container gives it no height,
   and labels read the theme's OKLCH colours.
2. **6.2 Gates that see.** Three branches at once, so that every later step is judged by them:
   - **6.2a** (`6.2a-gallery-shots`): a screenshot of each gallery section in every theme, mode and density, compared
     with baselines in the pinned Playwright image by `vp run @basis/gallery#shots`, an axe check on each, a render
     matrix test, and a gallery page of the tokens. Built on 2026-11-09: each of the gallery's 84 sections is shot
     alone, its overlays open and its hovered, focused and pressed examples forced, in light and dark, comfortable and
     compact, against 336 baselines, with axe on each, `axe-core` pinned with the maintainer's approval. Cut on
     2026-11-11 by the maintainer's decision, which replaces the matrix: eleven whole-page baselines, the busiest four
     pages in the default theme, light and dark, the tokens, and one page in each other theme, and axe on every section
     in the default theme, light and dark, recording no picture; a new component, state or feature gets no baseline;
   - **6.2b** (`6.2b-scale-harness`): `vp run @basis/parallax#bench`, a harness that measures load, sort, filter,
     search, pivots and drawing at 150,000, 1,000,000 and 2,000,000 rows against budgets, with a phase profile of the
     engine, written up in `docs/spikes/scale-1m.md`. Built on 2026-11-09: the harness runs the package's build with
     its limits raised outside the API, plain and throttled, against host and nightly budgets, and the engine's
     `profile` feature splits the load and the reference pivot into phases; today's figures agree with the review's
     within the shared host's noise;
   - **6.2c** (`6.2c-bundles-and-motion`): `@basis/ui` that tree-shakes, `vp run budget` for each route's bundle, lazy
     routes, and motion that suits a desktop drawn on the CPU, with a `motion` preference beside mode and density.
     6.2c built on 2026-11-09: an app bundles only the components it imports, `vp run budget` holds each route to its
     budget, the template's pages load lazily, veils appear at once and a change of preferences in one frame, and the
     user menu offers reduced motion; the 200 kB target for the consumer's one card is missed at 543 kB, as React DOM
     alone is 207 kB.
3. **6.3 The engine at 1,000,000 rows.** Lane Rust, one branch per sub-step in order, each starting and ending with the
   harness: a load that copies once (`6.3.1-load`), a progressive load (`6.3.2-progressive-load`), sorts on keys
   (`6.3.3-sort`), filters as kernels (`6.3.4-filter`), a typed group-by (`6.3.5-group-by`), no rebuild where the order
   alone changes (`6.3.6-rebuilds`), memory that comes back (`6.3.7-release`), narrower storage and build flags
   (`6.3.8-storage-and-flags`), and the new limit in bytes (`6.3.9-limit`). 6.3.1 built on 2026-11-09: the engine
   reads the page's stream a batch at a time into columns sized once and keeps them as a first load's table, so
   1,000,000 trades load fully in 3.2 s throttled, from 7.9 s, missing 3 s, and 0.87 s plain, from 2.8 s, in 242 MB of
   WebAssembly, from 995 MB. 6.3.2 built on 2026-11-09: a response's body reaches the engine chunk by chunk, a first
   load publishes its rows as they arrive, and `useDataset` reports `progress`, so 1,000,000 trades show their first
   rows in 1.7 s throttled, from 3.5 s, missing 1 s, and 0.24 s plain, from 0.97 s; fully loaded they take 0.72 s plain,
   from 0.97 s, and 4.1 s throttled, from 3.5 s, as the download, the load and the drawing share the quota. 6.3.3 built
   on 2026-11-10: a flat view sorts on an integer key for each row, a radix sort, and the table keeps each order for its
   current rows, so a toggle takes its runs backwards and a filter walks it: a first sort of a text or decimal column of
   1,000,000 trades takes 73 to 130 ms throttled, from 2.1 to 2.2 s, and 29 to 31 ms plain, from 0.5 s; a toggle 39 to
   49 ms throttled, from 1.3 to 2.1 s; a filter under a sort 98 to 119 ms, from 682 ms, missing 50 ms by the filter's
   own cost, which 6.3.4 takes on. 6.3.4 built on 2026-11-10: a flat view's filters test a column's rows in a loop for
   each type and operator into words of bits, a text column deciding each dictionary code once, and the table keeps the
   last filters' words, so a filter of 1,000,000 trades takes 31 to 71 ms throttled, from 72 to 170 ms, a search 32
   to 40 ms, from 331 ms, and a filter under a sort 31 and 38 ms, from 108 ms, meeting 100 and 50 ms. 6.3.5 built on
   2026-11-10: a leaf key of text and boolean columns packs into one integer, and counts and exact sums add up in flat
   arrays a measure at a time, so the reference pivot of 1,000,000 positions builds natively in 0.14 to 0.22 s, from
   0.55 s, and in the browser in 205 ms plain, from 516 ms, and 867 ms throttled, from 1,702 ms, missing 300 ms. 6.3.6
   built on 2026-11-10: a pivot keeps its tree when its groups' order, value filter, ranking or depth changes, and each
   node's child order once worked out, so expand all on 1,000,000 positions takes 71 ms throttled, from 1,042 ms, and
   collapse all 20 ms, from 799 ms. 6.3.7 built on 2026-11-10: a dataset no component shows is unloaded, components
   share one load of the same data, and a worker whose memory outgrew its tables is replaced once idle. 6.3.8 built on
   2026-11-10: a decimal column holds a word a value until one does not fit, so the 1,000,000 positions take 449 MB of
   WebAssembly, from 531, and the browser's build is optimised as one unit with SIMD, a module of 4.69 MB, from 5.17;
   narrower text codes, packed booleans, no sequence for a table with no key and `wasm-opt` were measured or weighed
   and left. 6.3.9 built on 2026-11-10: a table holds 500 MB of Arrow, about 1,000,000 rows of 40 columns, and
   10,000,000 rows, from 150,000 rows and 70 MB, and the demo's positions and trades are 1,000,000 rows each.
4. **6.4 The canvas on a Citrix desktop.** Lane Grid, one branch per item in order: digits that line up
   (`6.4.1-tabular-digits`), whole device pixels (`6.4.2-device-pixels`), one draw per frame and one row step per notch
   (`6.4.3-frame-aligned`), a scroll that moves pixels (`6.4.4-scroll-blit`), rows past the scrollbar's reach
   (`6.4.5-row-position`), less work in a pass (`6.4.6-paint-cost`), selection that does not count rows
   (`6.4.7-selection`), and the charts' costs (`6.4.8-chart-cost`). 6.4.1 built on 2026-11-09: the canvases draw in
   `--font-num`, Inter declared again with tabular figures on, at `@basis/ui`'s text sizes, 14 px in cells and 12 on
   axes, as the DOM's numbers are. 6.4.2 built on 2026-11-09: every canvas is sized from `devicePixelContentBoxSize`
   in whole device pixels, its rules and gridlines land on them, it sizes again when the ratio changes, and tests and
   screenshots run in Chromium at 1.25 and 1.5. 6.4.3 built on 2026-11-09: the grid and the pivot draw once an animation frame however many
   events arrive in it, a mouse's notch moves three rows at once and paints once, a trackpad's pixels stay smooth, and
   the bench starts Chromium at each ratio, since an emulated ratio, not the painter, made the throttled drawing at 1.25
   and 1.5 cost 5.5 ms. 6.4.4 built on 2026-11-10: a scroll by rows or across copies the pixels that stay through a
   scratch canvas and paints only what it exposed, so scrolling 1,000,000 trades three rows a frame repaints 9 % of the
   canvas, from all of it, at every ratio; throttled, the drawing is 1.8, 1.9 and 3.1 ms a frame at 1, 1.25 and 1.5,
   from 1.8, 2.3 and 2.8, within the 8 ms target, and the main thread is busy 3.9, 5.2 and 7.9 ms a frame, from 4.5,
   6.2 and 8.5, since the copy moves every pixel that stays. 6.4.5 built on 2026-11-10: past the scrollbar's native
   reach the grid aims a row's offset at the middle of its share of the scrollbar, so at 125 % the keyboard reveals
   every row of 1,000,000, where one in twenty landed a row early. 6.4.6 built on 2026-11-11: a cut text is fitted by
   halves, a few measurements where it took one for each character dropped; a pass with the frame and search it last
   drew walks only the rows the selection, the pointer or the choice of rows moved over, and reads whether a row is
   chosen once for the row; each area of columns is clipped once for all the rows, not twice a row; and moving along
   the header repaints the header alone. Scrolling 1,000,000 trades draws 1.0, 1.2 and 1.4 ms a frame at 1, 1.25 and
   1.5, from 1.1, 1.3 and 1.8, and 1.0, 1.5 and 2.3 throttled, from 1.5, 1.8 and 2.4. No pixel changed. 6.4.7 built
   on 2026-11-11: the grid holds every row but some as well as some rows, so the header's checkbox chooses every row
   of a flat view without fetching a key, past 1,000,000 rows as below, and a toggle no longer rebuilds the set;
   `onRowsChange` hands an app the choice as `RowsChosen`, while `onSelectionChange` and `selected` as keys keep their
   contract. 6.4.8 built on 2026-11-11: a pan or a zoom moves the plot as last painted at once, stretched to the range
   asked for, and the engine's answer then paints it, however long the worker is busy; a move of the shared pointer
   draws again only the charts of its group; a drawing being dragged still repaints the whole canvas.
5. **6.5 Themes.** Lane Theme, one branch per item in order: tokens for what opacity fakes (`6.5.1-tokens`), density
   in whole pixels (`6.5.2-density`), `defineTheme` (`6.5.3-define-theme`), `checkTheme` (`6.5.4-check-theme`), the
   choice of theme in the cookie (`6.5.5-theme-preference`), parallax on the same theme (`6.5.6-parallax-theme`), the
   default's identity and two more themes (`6.5.7-identity`), and the studio in the gallery (`6.5.8-studio`).
   6.5.1 built on 2026-11-09: no colour class takes an opacity modifier, which a test holds, since hovered and pressed
   fills, edges, the veil, a control that is off and a disabled field are tokens, the focus ring is a solid outline
   whose width and gap are variables, and durations, layers, the pill radius, the disabled fade and the shadows are
   named scales. 6.5.2 built on 2026-11-09: each density gives controls whole-pixel heights, paddings, icons and gaps
   of their own, Button's four sizes differ in both, and the stylesheet's base is the compact default, which a gallery
   test measures on every control. 6.5.3 built on 2026-11-09: a theme is one file of `ThemeInputs`, from each hue's
   curve to the chart palettes, the generator is pure functions of it, the default sits at `:root` and any other under
   `[data-theme]` with its dark mode on, around or inside it, `vp run @basis/ui#theme new NAME` starts one, and the
   default's stylesheet computes as it did. 6.5.4 built on 2026-11-09: `checkTheme` holds every shipped theme in `vp check`, through the
   repo's lint rule `basis-ui/check-theme`, to text at 5.5:1 on every surface and fill it sits on, the focus ring as
   drawn at 3:1, and every pair of chart series apart under each simulation, each failure ending with the nearest value
   that passes; the default's light green solid and gain, dark red and amber solids, dark ring, gain and loss, and
   chart colours moved to pass it. 6.5.5 built on 2026-11-09: the cookie holds the theme, which the head script puts
   in `data-theme` before the first paint and an unknown name reads as the default, the user menu offers the
   generator's themes once more than one ships, `BasisApp`'s `preferencesDomain` puts the cookie on the parent domain,
   a page follows another app's change through the cookie store's change event and, without one, on focus, and
   `vp run shot --theme` takes any shipped theme. 6.5.6 built on 2026-11-10: parallax drops the 13 tokens nothing read
   and `standardTheme`, `airyTheme` and `densityStep` from its API; `vp run @basis/ui#theme` writes its chart colours,
   held to the generator by a test; `basisTheme` sizes rows, the header, padding and the header's icons by
   `@basis/ui`'s control lengths, so rows are 28 px compact and 32 comfortable, from 24 and 30, and takes the bars'
   radius, the focus ring's width, the label line height and the two inks from the theme; canvases read their tokens
   again when a theme, density or `dark` class changes on any element, a stylesheet is swapped, or
   `applyPreferences`'s `basis:themechange` event fires, and a grid fits its columns again when its padding or icons
   change. 6.5.7 built on 2026-11-11: the default has a look of its own, a slate neutral whose tint shows,
   white cards on a grey page with an edge and a shadow, a deep blue brand that is vivid with dark text in dark mode,
   and statuses on curves of their own, a status's token on its text step and its solid an amber QA banner with dark
   text; `desk`, dense and dark-first, and `high-contrast` ship beside it, each passing `checkTheme`; the gallery, the
   grid, pivot, charts and demo are screenshotted in all three, 1,068 gallery shots among them, and the demo's menu
   offers the theme. The maintainer passed its choices of look on 2026-11-13, and step 8.1's theme replaced them. 6.5.8 built
   on 2026-11-11: the gallery's Theme studio page edits a theme's inputs, starting from any shipped theme, draws a
   preview of the components under the inputs' own rules as they change, runs `checkTheme` on each change and exports
   the inputs file, on `@basis/ui/theming`, which no app imports; the demo's studio of `--px-*` controls is gone.
6. **6.6 Grid features.** Lane Grid, after 6.3, 6.4 and 6.5, one branch per item: rich cells (`6.6.1-rich-cells`), a
   context menu and events (`6.6.2-context-menu`), saved views (`6.6.3-saved-views`), layouts typed by the dataset's
   rows (`6.6.4-typed-layouts`), states on the canvas (`6.6.5-states`), and small charts that say what their marks are
   (`6.6.6-chart-finish`) 6.6.3 built on 2026-11-11: `SavedViews`, in `@basis/ui`, applies, saves, updates,
   renames, deletes and makes default a named view of any JSON state, over `browserViewStore` or `apiViewStore`, each
   reading a view back through the page's own parse; it sits in a filter bar's `actions` or beside a grid, pivot or
   chart, whose layouts are its state. 6.6.1 built on 2026-11-11: a layout's `cells` draws a column as a data bar, a
   heat fill, a badge, a sparkline or a link, and its `rules` give a cell a tone's ink, tint or bold by a filter's
   condition; the engine gives each frame of a flat view its bar and heat columns' domains, the theme gains
   positive, warning and info inks and tints, and the Excel export writes them as data bars, colour scales and cell
   formats, with a Notes line for a badge's shape, a sparkline and a rule Excel cannot test. 6.6.2 built on
   2026-11-11: a right click on a cell opens `@basis/ui`'s `ContextMenu` at the pointer, with copy, copy with
   headers, filter by the value or exclude it, sort, pin, fit one column or all, export and the app's own items; the
   grid gains `onCellClick`, `onRowActivate` and `onContextMenu`, `GridHandle` gains `scrollTo`, `getSelection` and
   `copy`, and a drag that selects past the edge scrolls. 6.6.4 built on 2026-11-11: `useDataset<TRow>` types its
   views' layouts, so `Grid`, `Pivot`, `Chart` and `useView` take only the rows' column names (`LayoutFor<TRow>`),
   every `LayoutInput` field has a doc comment, and about 40 internals moved to `@basis/parallax/internals`. 6.6.5
   built on 2026-11-11: the body draws a still skeleton while the first rows load and says when no row matches, and
   a column without a title is headed by its name made readable, `Market value (USD)`, in the grid and its exports.
   6.6.6 built on 2026-11-11: a chart at a tile's size names its marks in a small legend where they need it, a pie's
   slices or more than one series, rather than showing none.
7. **6.7 Components for real apps.** Lane Components, after 6.5.1 and 6.5.2, one family per branch in order: the shell
   (`6.7.1-shell`), the filter bar (`6.7.2-filter-bar`), `DataTable` (`6.7.3-data-table`), `StatCard`
   (`6.7.4-stat-card`), dates (`6.7.5-dates`), forms (`6.7.6-forms`), choosing (`6.7.7-choosing`), display
   (`6.7.8-display`), long lists (`6.7.9-long-lists`), and one vocabulary of props (`6.7.10-vocabulary`).
   6.7.1 built on 2026-11-09: `AppShell` has slots for its header and the sidebar's header and footer, an icon rail,
   groups in its navigation and one tooltip delay; each page is a `Page`, with its title, description and actions over
   content that scrolls or fills the window, whose `breadcrumb` titles the last breadcrumb from a query's data; the
   palette's commands take keywords, a group, an icon and a shortcut; the page shown is a shortcut scope, and a
   conflict logs an `ERROR` line; a repeated `toastError` counts on its open toast; and parallax's demo runs on the
   shell, with its palette, shortcuts and breadcrumbs. 6.7.2 built on 2026-11-09: `FilterBar` filters a page's rows by
   text, a choice, several choices, a range of days and a range of numbers, on `@basis/ui`'s Select, Combobox,
   DateRangePicker and AmountInput, with a chip for each active filter and Clear all; `defineFilters` declares the
   filters, `filterSearchSchema` gives the route its Zod `validateSearch`, `useFilters` reads and writes the address,
   and `filterRows` keeps the rows. Back and Forward restore the filters, and typing is one history entry. Its
   `FilterValues` are the seam for saved views (6.6.3), which restore them with `setAll`, and for the controlled
   `DataTable` (6.7.3). The example app's conventions page filters its table with it. 6.7.3 built on 2026-11-10:
   `DataTable`'s sort, text filter, hidden columns, page and selected ids can each be the app's, with its change and a
   default; `filterBy` takes a FilterBar's values; it pages 50 rows unless told otherwise, memoises its rows, draws a
   row's checkbox and actions button as the browser's own and its menus when they open, filters by the text its cells
   show once typing pauses, and has `onRowClick`, a header that stays in view and column widths. With the CPU slowed
   four times, at its row cap, before and after: the first render's longest frame 3.9 to 8.3 s, now 267 to 346 ms
   alone (target 200 ms, missed: PLAN.md, "Found while building"); a key in the filter 1.0 to 1.4 s, now 96 to 159 ms;
   a change of mode 3.1 to 4.1 s, now 146 to 171 ms. 6.7.4 built on 2026-11-11: `StatCard` shows a dashboard's figure,
   its change with an arrow, a sign and a colour that `rising: "loss"` turns round, its recent values as a sparkline
   coloured the same way, and a skeleton while it loads. 6.7.5 built on 2026-11-11: `DatePicker` takes any date, such as a
   maturity, on the as-of field's input and grid, `MonthPicker` a month, and `DateRangePicker` gains the past month,
   three months and year, a range typed From and To, and Clear. 6.7.6 built on 2026-11-11: `FormTextField`, `FormAmountField`,
   `FormDateField`, `FormSelectField` and `FormCheckboxField` bind a TanStack Form field to its control, label,
   description and errors, and `submitErrors` puts a 422's on them, replacing the bindings the example's settlement
   form, the gallery's two forms and `vp run new form` each wrote by hand; `UnsavedChangesGuard` asks before a page
   with unsaved changes is left, and `TypedConfirmDialog` asks for a name to be typed before an action that cannot be
   undone. 6.7.7 built on 2026-11-11: `MultiSelect` chooses several with Select all and a count,
   `NumberField` and `Toolbar` wrap Base UI's, `Tree` and `TreeSelect` choose a node on the tree view's keys, and a
   list of identifiers pasted into a `SecurityPicker` of several adds every security it finds. 6.7.8 built on 2026-11-11:
   `DescriptionList` lays out a detail page's facts, and `HeatCell` fills a `DataTable`'s cell on the theme's scales,
   its ink measured from the stylesheet so it reads on every step it can in each theme and mode. 6.7.9 built on
   2026-11-11: `Combobox`, and the pickers on it, draw at most 100 items with a line that says to type to narrow them,
   and a `Select` past 100 items reports an error naming `Combobox`; TanStack Virtual was not needed. 6.7.10 built on 2026-11-11: every input takes Select's two sizes, every component's props type is exported, named
   for it, and the lint refuses Radix's `asChild` with a line that says `render`.
8. **6.8 The agent's toolbelt.** Lane Preset, in order, since preset changes land one at a time: a catalogue that
   answers, with `vp run docs NAME` (`6.8.1-catalogue`), lint that costs fewer rounds (`6.8.2-lint-limits`), the doors
   that are open (`6.8.3-closed-doors`), one verdict, `vp run verify` (`6.8.4-verify`), a shot that explains itself
   (`6.8.5-shot`), scaffolds, `vp run new` (`6.8.6-new`), checks that read code, for ctzd (`6.8.7-check-routes`),
   upgrades (`6.8.8-upgrade`), the template proven in CI (`6.8.9-template-ci`), and skills (`6.8.10-skills`).
   6.8.1 built on 2026-11-09: `vp run docs NAME` prints a component, hook, function, type or module from the catalogue
   in about 60 lines, `--search` finds one by purpose and `--json` prints either, the catalogue lists the props each
   component takes from Base UI, every type an entry names, the hooks and functions, the subpath modules and parallax's
   components, hooks and `LayoutInput` fields, each prop held to the component by a type-checked probe, and the README
   keeps what an app needs, with a changelog, while `CONTRIBUTING.md` holds the rest.
   6.8.2 built on 2026-11-09: in app code the six limits a table page failed are loosened or off, as the design lists,
   while basis-ui's own code keeps them, and `no-restyle`, the `fetch` ban and the raw-colour errors name the variants,
   `vp run docs NAME` and the tokens meant, with nothing after them that contradicts them.
   6.8.3 built on 2026-11-09: the doors probes found open fail, each with an `ERROR` line that ends in its fix, in app
   code only: comments that turn a check off, but `oxc/no-barrel-file` in `src/api`, refused by the lint and read as
   text by `check-full`, now `verify`, and counted by `vp run review`; a plain element's `dark:`, `!`, selector variants, filters,
   black and white and template-string classes; dates and rounding by hand; every network API, `fetch` in `src/api`
   among them; the libraries the design rejects; and, in the drift check, `src/styles.css`, `tsconfig.json`,
   `vite.config.ts`, `.gitignore`, now a framework file, and the dependencies an app may have.
   6.8.4 built on 2026-11-09: `vp run verify` runs sync, client, fixtures, config, lint, types, tests, build, budget
   and suppressions, each to its end, then prints one summary, each failure the stage's `ERROR` line with its file and
   line, or with `--json` one line of `VerifyReport`, read from each tool's machine format; `--stage NAME` runs some.
   The commit hook runs the fast stages, about 3 s in `packages/example`, and the push hook every stage, about 18 s;
   `check-full` is an alias that says so, and `packages/consumer`, with a test now, passes it as a ctzd app.
   6.8.5 built on 2026-11-09: `vp run shot` writes, beside the picture, the accessibility tree and the console, each
   request to `/api` with its status and source, named by fixture mode's headers, and axe's check, a violation failing
   it, with Base UI's four known exceptions by rule and selector. It takes `--mode`, `--density`, `--theme default`,
   `--selector`, several routes, `--all` from the router, steps (`click`, `hover`, `type`, `press`, `wait`), `--compare`
   with Playwright's comparator, and `--json`, one line of `ShotReport`. In `packages/example` it finds the shell's
   two `main` landmarks and its sidebar outside any landmark, left to the shell's step.
   6.8.6 built on 2026-11-09: `vp run new table|page|form NAME --operation ID` writes a page from the operation's
   schema, a DataTable with a column for each field of a row, a card of the fields, or a form bound to the generated
   Zod schema, each number by its display format, with its test, a fixture and its route, which pass the app's lint,
   types and tests as written, then prints `vp run verify` and `vp run shot /NAME`. An unknown operation fails with the
   closest ids, and an existing file with `--force`. `vp run fixtures check` checks each fixture's body against its
   schema as the client reads it, and `vp run fixtures new OPERATION [--status N]` writes one the schema accepts.
   6.8.7 built on 2026-11-09: `checkRoutes(routeTree, { params, signIn })` in `@basis/ui/testing` makes one test per
   route, rendered in `BasisApp` in happy-dom on `fixtures/`, matched as fixture mode matches them, then the generated
   handlers. Through a setup file `basisTest()` adds, the fixture-mode plugin gives it the fixtures and the values each
   one's path gives its operation's path parameters. It fails with an `ERROR` line for each request nothing answers,
   in fixture mode's words; each error reported to telemetry, raised by `toastError` or written to the console; a page
   still loading after 10 s; and each axe violation. A route with a parameter opens at a fixture's value, by path or by
   the parameter's name, as `vp run new` names it, or is skipped with a line. `expectAccessible(container?)` runs the
   same check anywhere. axe in a test runs `vp run shot`'s rules and Base UI's exceptions, less those that measure the
   drawn page (`color-contrast`, `link-in-text-block`, `target-size`, `scrollable-region-focusable`) and those that read
   `index.html`, in Chromium as in happy-dom. `packages/example` and the template call it in `src/routes.test.ts`; on
   the example its three routes take 0.6 s in happy-dom, 1.7 s for the file.
   6.8.8 built on 2026-11-10: `vp run upgrade [VERSION]` refuses a tree with changes not committed, or an app linked to
   the workspace, says so when the installed version is the latest, refuses an older one, then installs `@basis/ui`
   and `@basis/parallax` at one version, prints the new version's changelog entries after the installed one, runs
   `vp run sync`, the codemods the releases in between ship, oldest first, and `vp run verify`, and ends with a
   summary of what it did and each entry's "What to do:". `--dry-run` installs the release in a temporary folder with
   the app's `.npmrc`, prints the same with each codemod's change line by line, and changes nothing. The changelog's
   headings are `## Unreleased` and `## VERSION - YYYY-MM-DD`, read by `src/preset/changelog.ts` and held by a test; a
   codemod is `src/codemods/VERSION/NAME.ts`, built to `dist/codemods/`, exporting a transform over the app's files
   that git tracks, `unreleased/` until a release renames it. The first, `fetch-rule-name`, renames
   `eslint/no-restricted-globals` to `basis/no-fetch` in disable comments, found by Oxc's parser from `vite-plus`. The
   tests run the task against a fake `vp` and a feed of folders, on a temporary git clone. Not yet: an upgrade from a
   version older than this one runs that version's `upgrade`, without codemods; none was released.
   6.8.9 built on 2026-11-10: `vp run @basis/create#prove` packs `@basis/ui`, `@basis/parallax`, its engine built in
   the tarball, and `@basis/create`, makes an app from the packed template in a temporary folder outside the
   workspace, as `vp create` copies an org template, installs it from the tarballs through a pnpmfile outside the
   app, commits it through its hook, and runs `vp run verify`, `vp run shot --all` and `vp build`, then checks git has
   nothing left to commit; a stage that fails names itself in one `ERROR` line. CI's `template` job runs it when
   `packages/ui`, `packages/parallax/src`, `packages/create` or the workflow changes, every step with a timeout, and
   Playwright's install, in every job, three minutes and once more. The template failed one way: a packed package drops
   its `.gitignore`, so the app had none, failed the sync stage, and its lint read `node_modules` until it was killed;
   the template holds it as `_gitignore`, which `vp create` renames. The root's lint still skips the template, which is
   linted as the app made from it, by its own configuration. `vp create @basis:app` itself gave way in Phase 7 to
   `vp dlx @basis/create` (7.8). 6.8.10 built on 2026-11-11: beside `drive-the-app`,
   which now names the three themes, `build-a-page` starts a page from an operation and names the components to reach
   for, `show-data` shows a large table, a pivot or a chart with `@basis/parallax`, and `verify-the-app` runs and reads
   `vp run verify`; `vp run sync` writes each into an app, and the block of `AGENTS.md` it writes names them.
9. **6.9 The showcase** (`6.9-showcase`, then a branch per page). `packages/showcase`, made from the template, with ten
   pages: overview, blotter, positions, relative value, P&L explain, curves, a bond, booking a trade, import, and a
   probe of the desktop. An agent builds it with only the shipped tools, and logs in `BUILDING.md` each place they fell
   short. Built on 2026-11-11: `packages/showcase` is the template copied as `vp create` copies it, with its own
   `openapi.json` and generated client, and no backend: `packages/showcase-data` writes parallax-datagen's 1,000,000
   trades and positions, 600 bonds, the attribution and the curves into `fixtures/generated/`, which git ignores, with
   the fixtures derived from them, and the committed fixtures name the tables by `body_file`. Its ten pages pass `vp run
   verify`, its route checks render each in Chromium, and a test drives the booking through its typed confirmation to
   the desk's 422 on its fields, in Chromium and in a Node DOM; CI's parallax job verifies it on 5,000 rows. The
   chrome: the user menu's theme, mode, density and motion, the command palette, `?`'s shortcuts, and the performance
   overlay as a palette command. `vp build --mode fixtures` builds it as static files; on this host, in headless
   Chromium, 1,000,000 trades show their first rows in 0.8 s, sort in 44 ms and pivot in 48 ms. The tools fell short
   eight times, each fixed in a package: `arrowResponse`, `body_file`, the build in fixture mode, `fixtures/generated/`
   in the framework's `.gitignore`, the grid's resize observer, the catalogue's union schemas and spreads, the
   show-data skill, `PerformanceOverlay` and `FormSecurityField`; `BUILDING.md` lists five left, each with its reason.
   Not yet: the shipped tools alone, since the maintainer chose on 2026-11-11 a verified showcase over a measure of
   the skills, so the library's source was read where that was quicker.
10. **6.10 Citrix validation (work).** The maintainer runs the built showcase on a Citrix desktop and sends back the
    probe's and the performance overlay's reports and screenshots. The limit, the budgets and the motion defaults are
    then set from the desktop's figures. This is spike 0.3's Citrix repeat, on the new engine.

## Phase 7: release readiness

Lanes A and B. This phase takes basis-ui from a demo to what tens of developers at the firm can build on. It comes from
a review of the whole repo on 2026-11-13, which ran the checks, read every area, and made an app from the packed
template on `winbox`, the Windows machine that stands in for the firm's desktop, and it carries out the decisions the
maintainer made that day: sign-in by Windows authentication, with the token in local storage; an app's own Dockerfile
and pipeline; a rate field that needs its unit; and the UI on Windows only. Its plan and each area's findings were
kept in `docs/release-plan.md` and `docs/review/` while it ran, and deleted when it closed: this section is the
summary, `packages/ui/CHANGELOG.md`'s 0.1.0 says what changed for an app, and git keeps the rest (the plan as it
stood is at commit `bc0e6fe`). Its steps pushed straight to `main`, as Phase 6's did, each lane from a worktree of
its own. One decision was taken while it ran, under the maintainer's leave: Vite+ 1.5.0's `vp create` rewrites every
app it makes into a configuration the app's own drift check refuses, so `@basis/create` makes a repo itself, with `vp
dlx @basis/create NAME`.

1. **7.1 The API layer and the shell.** A 204 or an empty body no longer fails a request that succeeded, an error
   that is no problem details keeps its status, a programming error is not shown as a network failure, and the dev
   server's body files cannot reach outside the fixture folders. Built on 2026-11-13: a failed `fetch` is a
   `NetworkError`, a hook's `error` is typed as what the client throws, a collector that throws cannot stop a toast,
   and a route test makes its router with the app's own options.
2. **7.2 Sign-in.** `windowsSignIn`, the adapter for a token endpoint behind Windows authentication, the user's
   roles, and a production build that cannot sign users in with the fake. Needs 7.1. Built on 2026-11-13: the token
   in local storage, renewed before it expires and, without a word, when an API refuses it; `useUser` and `roles`;
   `basis:sessionchange`; a dataset's request answered as a query's; the template's `src/sign-in.ts`; and verify's
   build stage refusing a production build that holds the development key. Not yet: a real token endpoint, the
   firm's.
3. **7.3 Inputs and forms.** What the review found in the amount, date, filter, import and form components. Built on
   2026-11-13, all fifteen findings: a rate needs its unit, an import's preview shows what is sent, a form field is
   `optional` or `nullable` as its schema is, and a portaled form never submits its parent.
4. **7.4 Tables, saved views, shortcuts, overlays and navigation.** What the review found there. Needs 7.3. Built on
   2026-11-13: a table sorts by its columns as they are now, a shortcut's keys follow one stated grammar, a store
   keeps the views it cannot read, toasts show over a dialog, and the sidebar reads a nested route tree.
5. **7.5 The utilities and the file readers.** A CSV or a workbook that is damaged or hostile fails with a reason,
   at once. Needs 7.2. Built on 2026-11-13, with a test that flips a workbook's bytes; a column of identifiers says
   so and sorts as text; a closed trade date rolls before it settles.
6. **7.6 The preset's tasks.** On Windows as on Linux: `shot` and `verify` end, `doctor` finds what stops a desktop,
   and a stage never passes when its tool crashed. Built on 2026-11-13 and proven on winbox, on Windows and in WSL:
   an upgrade that stops part-way is finished with `--continue`, sync keeps an app's own files, and on a Windows
   desktop without Playwright's Chromium `shot` and the budget use Edge. Not solved: screenshots in WSL with no GPU,
   which time out at random.
7. **7.7 Lint rules, scaffolding and the fixture tooling.** The holes and the false alarms the review found. Needs
   7.6. Built on 2026-11-13: `cn` is `@basis/ui`'s and the class rule reads where a file writes its classes, the
   suppression scan reads comments through the parser, what `vp run new` writes passes on a second document, and a
   generated client's mocks pass its own schemas, optional properties and string formats among them.
8. **7.8 The template, the synced files and the docs.** A repo that `vp create` can make, pinned to its Node, the
   deploy files handed to the app, a page that says when a browser is too old, and the docs a person starts from.
   Needs 7.7. Built on 2026-11-13: `vp dlx @basis/create NAME` makes the repo (7.13), a Node older than the pin stops
   the install with the fix, the Dockerfile and Caddyfile are the app's, a browser before Chrome or Edge 144 is told
   so, and every README sample compiles in a test.
9. **7.9 Parallax's React layer.** A view the engine refuses recovers, a dataset is never loaded for nobody or shown
   to the next user, and a restart does not fail what was still on its way. Built on 2026-11-13, with `onError` on
   `Grid`, `Pivot` and `Chart`, a load that is cancelled when nobody waits for it, and a provider that mounts in a
   Node DOM.
10. **7.10 The grid and the pivot.** A choice of rows that stays true through a filter, a click that lands on the row
    under it at any scaling, and filters that take what the column shows. Needs 7.9. Built on 2026-11-13: rows are
    known by their key with `rowKey` alone, a copy pastes text as text, and the keyboard reaches the header's
    checkbox, a link and the cell menu; the README says what a screen reader gets.
11. **7.11 The charts.** An axis that cannot hang the page, series named as the engine names them, and the small-data
    API as its docs show it. Needs 7.10. Built on 2026-11-13: a grouped chart draws up to 2,000 groups or says what
    to change, the measure tool measures the line pressed, and a setting a chart does not draw is refused. Not built:
    stacked areas, bars on two axes, a log axis under a scatter's density.
12. **7.12 The Rust.** No panic that data or a layout can reach, a panic that says what it was, a load that grows as
    a stream of any shape arrives, and memory that is bounded. Built on 2026-11-13, with integer overflow checked in
    the browser's build. A table sent as one large record batch still costs its stream beside the table while it loads;
    basis's APIs no longer send one, since basis writes batches of at most 65,536 rows and its contract says so
    (jacobragsdale/basis#37, closed the same day).
13. **7.13 CI.** The template proven on Windows, and the wasm built as it ships. Needs 7.8. Built on 2026-11-13: a
    `windows-latest` job makes the app with `vp dlx @basis/create` from the Linux job's tarballs and proves it, the
    package job fails unless the module names `simd128`, every action is pinned by its commit, and each push to
    `main` has a run of its own.
14. **7.14 Release.** The proof on winbox again, the end-to-end suites, the changelog, version 0.1.0 and its tag.
    Needs every step. Built on 2026-11-13: from the packed 0.1.0 packages, an app made with `vp dlx @basis/create` was
    installed, committed through its hook, verified, pictured and built on winbox in 54 s, with nothing left running,
    and in WSL the same but for its pictures, which still time out there with no GPU; the showcase's 1,000,000 trades
    ran in Edge 157 on winbox as before the phase (first rows 1.1 s from the page's load, all rows 4.4 s, scrolling
    at 16.6 ms a frame, no console error); CI passed every job on Linux and the template's on Windows. Not yet, and
    the maintainer's at the firm: a desktop with no admin rights, the internal feed, the real token endpoint, and
    step 6.10.

## Phase 8: design refresh

Lane A. The maintainer found the components plain, "basic", and asked on 2026-11-28 for research into the design
languages people praise and for every change it proposed. The research, kept outside this public repo, read what
Hacker News and X say of Linear, Raycast, Stripe, Vercel and others, the published systems of Linear, Vercel's Geist,
Radix, Carbon, Primer and Cloudscape, and the craft writing of Rauno Freiberg, Emil Kowalski, Josh Comeau and Vercel's
interface guidelines. It found basis-ui's machinery sound and its values left at shadcn's and Tailwind's defaults.
Its steps were built at once in three worktrees and merged into the first.

1. **8.1 The theme.** A calmer grey, an ink-blue brand, a page a clear step below its cards, a sidebar that recedes,
   shadows in layers, whole-pixel radii that nest, Inter's tracking on every type step and its optical sizes bundled,
   table row heights per density and the destructive solid's hover and press. Built on 2026-11-28, with the checker's
   nearest values taken for four of the default's light chart colours on the darker page.
2. **8.2 The components the research named.** Card's `flat` and `inset` variants and a banded header, Page's 24-pixel
   title with an eyebrow, meta and tabs, Badge as tall as its text with a dot, Table and DataTable with a filled head,
   a `density` and stripes in a frame, Button's `destructive-solid`, Alert's `quiet` appearance, the environment as a
   stripe and a badge outside production, the sidebar's brand mark, StatCard's comparison, Tooltip's shortcut and
   DescriptionList's grid. Built on 2026-11-28.
3. **8.3 Six components for a dense page.** SectionHeader, MetricStrip, MasterDetail, StatusDot, CopyButton and
   Timeline, a Workbench family with its gallery page. Built on 2026-11-28. Not yet: Escape to clear its selection,
   and CopyButton inside a tooltip's trigger.
4. **8.4 The showcase on them.** The overview's sections under headers, its chart cards banded and its alerts quiet
   but the critical; a bond's figures in a strip, its identifiers to copy and its coupons on a timeline. Built on
   2026-11-28, with the gallery's baselines recorded again, and parallax's chart, grid and pivot screenshots, whose
   neutral and four light series moved, recorded again in Docker. Angular parity, the comparison of parallax's
   canvases with the Angular layer's recorded screenshots, was retired at the maintainer's word on 2026-11-28, and its
   specs and reference pictures deleted.
5. **8.5 The phone.** `AppShell`'s `phoneTabs`, a tab bar and a back bar below `md` with the document scrolling,
   `Lightbox`'s swipes, `useSwipe`, the safe-area utilities, `--gutter` and `--sticky-top`, and a touch screen's
   pressed pictures, for a picture-led app opened on phones. Built on 2026-11-29; removed in step 9.1 on 2026-12-04.

Before the refresh, on 2026-11-27, the same picture-led app's needs were built outside these steps: `Picture`,
`PictureCard`, `PictureWall`, `Lightbox`, `Swatch` and controls' `variant="overlay"`, the `gallery` theme with Source
Serif 4, and display type, a heading face and weight a theme sets, `text-3xl` to `text-6xl` and `TypographyDisplay`.
They were removed in step 9.1 on 2026-12-04, but for `TypographyEyebrow`, which `Page` uses, the heading face and
weight, `data-default-preferences` and the twelve icons.

## Phase 9: work scope and agent readiness

Lanes A and B. The maintainer decided on 2026-12-04 that basis-ui is for the firm's work alone: desktop apps for a
firm that trades fixed income, on Citrix desktops in Chrome and Edge, with no phone, touch screen or Safari. What was
built for a personal picture-led app, Phase 8's picture components, phone layout and `gallery` theme, leaves the
library; the commit before is tagged `pre-work-scope`. The phase also fixes what four reviews of the code found that
day, in the components' keyboard and screen-reader behaviour, their types, the theme, parallax's React layer, the
preset and the tests, and measures how agents of three sizes of model build an app on the library.
The phase closed on 2026-12-05, and its plan is removed: the items below hold what each step built, and
[the agent trials](evals.md) what the two rounds found.

1. **9.1 The work scope.** The picture components, `AppShell`'s `phoneTabs` with its tab and back bars, the swipes,
   the safe-area utilities, `--gutter`, `--sticky-top` and the coarse-pointer rules, controls' `variant="overlay"`, the
   `gallery` theme and Source Serif 4, and display type, `TypographyDisplay` and the steps past `text-2xl`, removed.
   The headings' face and weight stay theme inputs, `fonts.display` and `fonts.headingWeight`, the sans at 600 in
   every remaining theme, since the headings, `Page` and `SectionHeader` read them and step 9.8 extends the weight to
   card and stat titles. Board, the Workbench family, the sidebar's sheet below `md`, `Drawer`, `Resizable`'s handle and
   `data-default-preferences` stay. Built on 2026-12-04. Not yet: the gallery's whole-page baselines, whose theme
   picker and feedback page changed, are recorded again in step 9.13.
2. **9.2 Checks an agent can trust.** A route's test fails on a request only orval's generated handlers answered,
   naming the `vp run fixtures new` to run, and on a route with a parameter and no sample, which `checkRoutes`' `skip`
   excuses only with a reason; a `GET` fixture outside `fixtures/generated/` that no page asked for is a `WARNING`
   line. `mockApi` logs each request with its parsed body as `requests`, and answers one no handler takes with a `501`
   that fails its test; the example's tests run on it, and its settlement test reads the log. A fixture's
   `request.body_match` picks among fixtures of one request by a part of its body, checked by `vp run fixtures check`,
   so the showcase books a trade and shows the desk's 422. `vp run verify` logs each run and failure in the git folder,
   `--log` sums the log up, and `vp run review` counts the runs that failed on the way. The gallery's `test` and
   `test-node` build `@basis/ui` first. Built on 2026-12-04; step 9.10 sends the `WARNING` lines past the reporter, so an
   agent sees them on a passing run under Vitest's `minimal`. Not yet: the showcase's route tests still need its
   generated data, which needs Rust.
3. **9.3 Keyboard and screen reader in the shell.** `AppShell`'s "Skip to content" as Tab's first stop, and a change
   of pathname that moves the focus to the new page's heading, or its main region, and speaks the title once in a
   polite live region, past a page that suspends and never from an open dialog; the sidebar `inert` while it is off
   the canvas; `MasterDetailList` one stop for Tab; `Tree`'s rows' `aria-posinset` and `aria-setsize`; the date grid's
   and `MonthPicker`'s step buttons focusable when disabled; and shortcut layers, by which a shortcut declared inside
   a dialog's, alert dialog's, sheet's or drawer's content runs while it is in front and the page's wait. Built on
   2026-12-04. Not yet: the table's page steps and `FileImport`'s, which step 9.5 makes focusable when disabled;
   the `?` overlay opened from inside a dialog, which `?`, the app's own key, cannot be while one is open; and a
   preference that turns the single-key shortcuts off, the maintainer's to decide.
4. **9.4 Board.** `Board` is one tab stop: a card's "Move to" button is in the tab order only beside the focused
   card, and the context-menu key or Shift+F10 opens the menu from the card. One menu serves the board, anchored to
   the card that opened it. Ctrl with Left or Right moves the focused card a column, with Up or Down a lane; after a
   move by keys or the menu the focus is on the card in its new cell, and a polite status line says "Moved NAME to
   COLUMN in LANE", or that a move was refused and, when `canMove` returns a string, why. A key, a drag or a click
   draws again only the cards it touches, where each drew all of them: the board's context is split from each card's
   focus, choice and drag, and cards and cells are memoised, so on 300 cards an arrow key and a drag over a cell's
   edge cost no long frame with the CPU slowed four times. Column and lane ids are type parameters inferred from
   `columns` and `lanes`, carried to items, `canMove`, `onMove` and `empty`. Built on 2026-12-04.
5. **9.5 Data components.** `FilterBar` keeps the focus as a clear removes the button pressed, and says `resultCount`
   in a status line; `FileImport` keeps one element round its stages, moves the focus to the preview's summary, a
   status line, and back to "Choose a file", and loads the workbook reader as a chunk of its own only for a workbook;
   `DataTable` says its rows in a status line on every table, the sort too, keeps its page buttons focusable, scrolls a
   focused row clear of its sticky head, types its column ids from its columns, and takes `selectionActions`, the
   buttons for every selected row at once; `EntityPicker` says how many results arrived; and the tests a review found
   missing, of SavedViews' rename, default and refused changes, DataTable's error over rows it holds, and FileImport's
   "Choose another file". Built on 2026-12-04. Not yet: `DataTable`'s `useControllable` stays, since `useControlled`
   neither starts again from the default when the app lets go of a part nor tells the app of a change to the same
   value; the gallery's data page baselines, which gain the footer and the bulk actions' section, are recorded again
   in step 9.13.
6. **9.6 Types an agent cannot get wrong.** A form field takes only a field that can hold what its control writes,
   `FieldBinding`, so `FormTextField` on an enum's field and `FormAmountField` on a `z.number()` one no longer compile,
   and no cast or suppression is left in the bindings. `RadioGroup`, `Tabs`, `Slider`, `ToggleGroup` and the menus'
   radio groups take one value type, as `Select` does. `filterRows`' fields are typed by their filter's kind.
   `isCusip`, `isIsin` and `isSedol` are type guards, and `SecurityPicker`'s `kinds` types what its search is handed.
   The option bags of `dates`, `numbers`, `utils` and the formatter take `undefined`. `submitTo` is a form's
   `onSubmitAsync` from its schema and its send, which the example, the showcase and `vp run new form` use.
   `MultiSelect` and `Tree` keep their choice with `useControlled`. Built on 2026-12-04. Not yet:
   `data-table-control.ts`'s `useControllable`, step 9.5's, and `TreeSelect`'s and the multiple `SecurityPicker`'s
   choices, which still keep their state by hand; parallax's chart toolbar and the demo's appearance menu keep the
   `unknown` checks the erased types asked for.
7. **9.7 New inputs and form bindings.** `Price32Input` takes a Treasury price in 32nds as `formatThirtySeconds`
   writes it, `99-16`, `99-16+` or `99-162`, as a decimal or as a handle, through `parsePrice32` in
   `@basis/ui/numbers`, echoes the decimal, shows the price in 32nds once left, and refuses a decimal between two eighths
   of a 32nd with the nearest rather than rounding it; `price32Schema()` checks it in a form. `TimeInput` takes a time
   of day, `9:30`, `0930`, `930`, `9.30` or `9:30 pm`, as a `Temporal.PlainTime`, in the mono face and 24 hours, Up and
   Down stepping it to whole multiples of `step` within `min` and `max`. `FormTextareaField`, `FormRadioField`,
   `FormSwitchField`, `FormEntityField`, `FormMultiSelectField`, `FormDateRangeField`, `FormMonthField`,
   `FormPrice32Field` and `FormTimeField` are typed as step 9.6 types the others, with a required, optional and
   nullable type test each, and show a 422 that `submitTo` places. `MultiSelect` opens under control and takes its
   trigger's `aria-invalid`, `aria-describedby` and `onBlur`; `MonthPicker` and `TreeSelect` take `clearable`, whose
   Clear hands `onValueChange` `null`, typed so only a clearable one does. Built on 2026-12-04. Not yet: `vp run new
   form` names none of the new fields, since its fields' kinds come from the schema's type and format alone, and a
   time (`format: time`), a price in 32nds (`x-basis-format`'s `price32`) or an array of an enum is a new kind across
   the scaffold's shared field reader, form, view and test writers, which step 9.10 is changing; `MultiSelect` takes no
   `name`, since its "Select all" item's value would go into the form's data; `FormSwitchField` stands for the plan's
   `FormToggleField`, Switch being the control for a flag besides Checkbox; and a required `FormDateRangeField` has no
   empty value, so its Clear leaves the range as it was.
8. **9.8 Theme and CSS.** Every row a theme sets, the `md` control's height that parallax's grid takes and each of
   `tableRows`, is a multiple of 4 pixels, whole device pixels at 125 %, 150 % and 175 %, and `checkTheme` refuses one
   that is not with the nearest that is; `desk`'s compact `md` and `sm` went from 26 and 25 to 24. A parallax unit test
   holds the grid's scroll copy in each theme at each scaling. Letter spacing is the theme's: `fonts.headingTracking`
   and `fonts.capsTracking` give `tracking-heading` and `tracking-caps`, Tailwind's `tracking-*` are removed, and
   `basis/theme-classes` refuses one in app code. The titles of Card, Dialog, AlertDialog, Sheet, Drawer, Popover and
   Empty, and StatCard's and MetricStrip's figures, take the heading weight, and the titles the heading face. The
   stylesheet scans `dist/components` and `dist/shell` alone, 1.2 kB less CSS for `packages/consumer`, and the tabular
   face is the text's own Latin Inter file, so a page loads one. Built on 2026-12-04. Not yet: the preset's head script
   does not preload Inter, since the file's name is the app's build's and the preset is step 9.10's; an `@source` line
   for each module an app reaches, which would cut more of its CSS; and the screenshots of the changed titles and
   `desk`'s rows, which step 9.13 records.
9. **9.9 Parallax's React layer.** The theme watcher counts only the class, `data-theme`, `data-density` and
   `data-motion` of `<html>` and `<body>` and a stylesheet added to the head or taken from it, so a dialog's scroll
   lock, which writes their `style`, no longer makes every canvas read its tokens. The grid's search box sends its
   search once typing pauses for 150 ms, or at once on Enter, on clearing and on leaving the box. A selection repaints
   the cells it changed, each cell's drawn key holding whether it is selected and focused, and the focus's rows before
   and after whole: Shift+Down on a selection of 30 rows paints 42,896 device pixels where it painted 664,888, and the
   canvas matches a full redraw at 1, 1.25 and 1.5. `lineHeightSmall` takes a ratio of the small text's size or a
   length, as CSS's `line-height` does, so the `basis` theme reads `--text-xs--line-height` in a theme that gives it as
   a length. Tests that could not fail now can: the value axes over degenerate ranges ask for a tick wherever a value
   is finite, the wheel's zoom test checks the layout records it, and three fixed waits poll. Built on 2026-12-04. Not
   yet: the grid's column line and the focused cell's ring still derive from the foreground and `--primary`, not
   `--edge` or `--border` and `--ring`, since in the default theme each would change pixels, as the column line's 239,
   239, 239 in light to `--edge`'s 217, 220, 224, and the ring's 0, 88, 173 to `--ring`'s 76, 131, 201; so in the
   `high-contrast` theme the grid's lines stay faint until the screenshots are recorded again for it.
10. **9.10 The preset and the tests' structure.** Every task reads its arguments with one parser over `parseArgs`, so
    `--flag=value`, `--help` and an unknown flag's `ERROR` line, which names the flags it takes, are the same in each;
    one `TaskError` and one `runTask` print the line and set the exit code, for the tasks, the client's and the shot's
    scripts and the library's own. One reader of a `package.json` and its version, one `readOptional` and one listing
    of a folder's files replace their copies, and one walk over `openapi.json`'s operations serves the scaffolds,
    `vp run fixtures`, the client's generation and `vp run review`. `doctor`'s Playwright-not-installed branch, which
    the tasks' script never reached, is gone, and fixture mode waits with the library's own `debounce`. The
    catalogue reads a type argument's default from the file that declares it, so 231 props, `render` on most Base UI
    parts among them, show their real type, and a test holds every type in it to TypeScript that parses. The format
    oracle compares each fixture group as one list, 48 tests where it had 5,437; the gallery's render matrix shows each
    section alone once, or in each mode and density where its markup differs, flushed with `act` rather than slept on,
    13 tests in 7 s where 52 took 59 s; and a loop over a query's results first asserts how many there are. A
    `WARNING` line from `@basis/ui/testing` goes to the terminal's stderr, through a browser command in Chromium, so
    an agent sees it on a passing run, and `vp run verify` passes it on. Built on 2026-12-04. Not yet: the duplicates
    in files other steps own (saved views' `canonical`, the shell's `wait`, the debounces of `FilterBar`'s draft,
    `DataTable`'s toolbar and `EntitySearch`, the 15-digit limit of `AmountInput` and the filter's text), which each
    need a definition removed; the head script's preload of Inter, which 9.8 left to this step and which needs the
    app's build's file name; and splitting the render matrix by page and sharing its walk with `density.test.tsx`.
11. **9.11 Agent trials.** `packages/eval` gives an agent a task in a fresh app and grades what it leaves: the app
    is made from the checkout's packed packages over a small fixed-income API, Claude Code runs headless in it with
    the app's own `AGENTS.md` and skills, and the grade is `vp run verify` in the app, a hidden check the agent never
    saw, and counts read from the transcript: turns, cost, each failing `verify` and its cause, reads of the library's
    built files, lookups, and obsolete React idioms and `useEffect` in what was written. `prove` holds each hidden
    check to failing on the untouched app and passing on a reference. Twelve tasks. Round 1, 18 trials of six tasks
    with Haiku, Sonnet and Opus 5.5, was passed whole and measured friction, which items 9.15 to 9.18 answer; round 2,
    72 trials of all twelve, twice each, passed `verify` in every trial and its hidden check in 62, and the reading of
    the ten failures found the check at fault in most, which 9.21 corrects; its friction is items 9.19 to 9.26.
    [The agent trials](evals.md) holds both rounds, the smaller models' stumbles and the count of `useEffect`: one in
    90 trials, so no rule for it. Built on 2026-12-05. Not yet: a round on the library as 9.19 to 9.26 left it, so
    those changes are held by the suites and not yet by agents; round 2 graded again on the corrected checks; agents
    other than Claude Code; a task on a second API.
12. **9.12 Docs an agent can afford to read.** `docs/design.md`, 120 KB that `AGENTS.md` told every agent to read
    before any change, is a map of under 4 KB: a paragraph on what basis-ui is, a table of eleven pages under
    `docs/design/`, one for each area an agent works in, and the rule that a page changes with its decision. Its text
    moved into the pages unchanged but for the words that pointed above or below, which a script checked sentence by
    sentence; `docs/decisions.md` holds the dated decisions and the options decided against, newest first, each with
    its reason and its page. `AGENTS.md` and the CONTRIBUTING files send an agent to the map and the page for the
    folder it changes, every link and code comment that named a section of the design names its page, and
    `docs-links.test.ts` fails on a relative link or anchor in the docs, the root's Markdown or a package's README or
    CONTRIBUTING that resolves to nothing. Built on 2026-12-05.
13. **9.13 Integration.** Each step was built on a branch of its own and merged into `main` in turn, with the
    roadmap and the changelog taken from both sides and the catalogue, the theme's CSS and the lockfile made again.
    After the last merge every package's tests ran on `main`: `@basis/ui` in Node and Chromium, the gallery, parallax
    with its engine built, the example, the showcase, the demo and the trials' own. The gallery's eleven whole-page
    screenshots were recorded again in the pinned image, for compact rows of 24 px on the desk theme, the titles'
    weight, the three themes, DataTable's status lines and server pages, and the stale-version section. `ApiError`
    and `isApiError` moved to `api/api-error.ts`, re-exported where they were, to keep `fetch.ts` under its line
    limit. The first push's CI run found what this machine had not: parallax's grid, chart, pivot and demo
    screenshots, recorded again for the shell's and the type's changes; two tests too slow for a loaded build agent,
    so `@basis/ui/testing` gives `findBy...` and `waitFor` 3 seconds and a test in the Node DOM 15, and the
    catalogue's compile of every example its own limit; and three advisories on the Rust dependencies, answered by
    calamine 0.39, a `pin-project-lite` that is not yanked, and chrono's "unmaintained" accepted in `deny.toml` with
    its reason, since arrow alone brings it and no upgrade exists. Built on 2026-12-05. Not yet: `/bonds/$cusip` of
    the showcase is still not rendered in the Node DOM; the engine's message for an aggregate of the wrong type is
    not yet an `ERROR` line; `reportError`, which the components pass to `.catch`, is not defined in every Node DOM,
    where FileImport then logs a `ReferenceError` after a read, as CI's log shows and this machine's does not.
14. **9.14 Obsolete React.** A probe of old React idioms in an app found class components, a state set in an effect
    and index keys refused, and `forwardRef`, `memo`, `useMemo`, `useCallback`, `useContext`, `<Ctx.Provider>` and
    the default React import passing. The preset's `basis/no-obsolete-react` refuses the five APIs, imported,
    re-exported or read off React as `React.memo`, and React imported whole, and `basis/no-context-provider` refuses
    `<Ctx.Provider>`, but where the tag's name is imported from Base UI, whose `Tooltip.Provider` is a component; each
    in app code and the parallax demo, with an `ERROR` line naming its React 19 form, and `react/hook-use-state` off
    in app code, so a value made once is `const [value] = useState(() => init())`. The showcase's probe page reads the
    desktop once with `useState`, and the demo's two context values are plain objects the compiler memoises. Built on
    2026-12-05. Not yet: basis-ui's own code, which keeps its limits, keeps its calls for the maintainer to decide on:
    `useMemo` 12 in `@basis/ui`'s source, 8 in parallax's and 2 in the gallery's, `useCallback` 5 and 4, `memo` 3 in
    `@basis/ui`'s and `useContext` 2 in the gallery's, with no `forwardRef` or React imported whole; its two
    `<X.Provider>` tags are Base UI's, which the rule passes.
15. **9.15 Scaffolds and a first test run that pass.** Three defects an agent met before its own work. The desk
    scaffold test failed on `main`: `checkRoutes` took a route's sample only from a `GET`'s fixture, so the form
    `vp run new form` writes at `/book-trade/$deskId` was never opened; failing a `GET`, a 2xx fixture of another
    method whose operation takes the route's parameters gives it, as the form's own does. The first `vp test` after a
    page first imported a package failed with `Cannot read properties of null (reading 'useId')` and passed on the
    next: Vite reuses its pre-bundled dependencies while the lockfile and its configuration's hash are unchanged, and
    then never reads the app's modules, which `optimizeDeps.entries` named, so it found `@tanstack/react-form` or
    `@basis/ui/dates` only when a test loaded the page, bundled again under a new hash and reloaded the tests' page,
    whose modules from before the reload held one React and those after another. In a fresh app from the tarballs,
    on the cache `vp run verify` left, a form and a date picker's page each failed their first run before and pass
    now; a grid's and a chart's passed before as now, since parallax's dependencies were already named.
    `basis:test-dependencies` names every package module the app's modules import in `optimizeDeps.include`, read
    with Oxc's parser, so a new one changes the hash, and the template's proof gains a `first-imports` stage that
    adds a form and a page of the first imports and runs `vp test` once. And `vp run new form` binds a time, a list
    of choices, a price in 32nds and long text to step 9.7's form fields, and its test finds each field within the
    form, whose name a field's label may share. Then what 18 agent trials rewrote in every scaffold they used: a
    table's test finds a cell no other row shows, labels keep `CUSIP`, a route the sidebar lists takes a plain icon,
    `--path` names the route, a page or a form opens at a committed fixture of success and writes no placeholder, a
    refusal that was a form's only fixture gets its body as `request.body_match` beside the success written for it, a
    page lays out in `DescriptionList` with dates through `DateTime`, a rate takes `rateSuffixes`, and a form's test
    sends on the success and finds the 422 on its own handler; in a fresh app from the tarballs, a table, a page at
    `--path` and a form pass every stage of `vp run verify` but the budget. The pickers' examples pass the app's lint.
    Built on 2026-12-05. Not yet: a scaffolded table, 291 kB, and form, 293 kB, are over the template's largest
    budget, 265 kB, which holds a route with none, as they were before, so `vp run budget` fails a new page until it
    is given one; a test that lints the README's samples with the app's rules, which needs the fragments' own
    declarations kept out of 1,190 hits; `id-length` refuses an API's one-letter key, such as `q`, in the generated
    client's call; and a 422 fixture whose body equals the success's example is left unmatched.
16. **9.16 Looking things up.** In 18 agent trials, 21 calls grepped the built files or the catalogue for an icon's
    name, 34 printed `openapi.json`'s operations with a script, 13 read the built files for a prop's description that
    `vp run docs` cut at about 60 characters, and the searches "gain loss", "percent input yield", "route filters
    lazy", "fixture body match", `Link` and "Writing a fixture" found nothing, as `signed` found only sign-in. `vp run
    docs icons` lists the icons by group, from the catalogue's new `iconGroups`, `vp run docs NAME` prints one by any
    of its names, and a name it lacks fails with the nearest; `vp run docs api` lists the app's operations, and
    `api/ID` prints one's parameters, body and responses one level down, with the generated client's names for it,
    through the shared walk. The view of one entry prints each prop whole; a search reads props, README sections and
    `###` subsections, icons and operations, ranks a prop's name above a mention, quotes what it matched, and one that
    finds nothing names the closest entries; `AmountInput`'s and `FormAmountField`'s `@use` and the README's
    `FilterBar` section gained the words the trials used. Each task's echoed command names its script through
    `node_modules/@basis/ui`, so `vp run doctor`'s first line is 75 characters where it was 268 in a scratch app, and
    verify's "Not recorded" line shows only when untracked files alone stop the record. Built on 2026-12-05. Not yet:
    Vite+'s `⊘ cache disabled` after each command, which no setting turns off.
17. **9.17 Checks that measure and fix.** From 18 agent trials. `vp run verify` formats the app's files before it
    checks them and names them in one line, since formatting was the stage that failed most; in CI and in the hooks,
    which pass `--no-format`, it writes nothing. `vp run shot` starts and stops its own `vp dev`, as the skills, the
    template's `AGENTS.md` and the README now say; `vp dev` records its process and port, and `vp run dev-stop` stops
    exactly that process, so an agent that started one for Playwright never stops a server by name. `vp run budget`
    weighed the shell alone: the production build's sign-in failed in the headless browser, so no route rendered and
    every route of the template weighed 243.5 kB. It now answers the token request with a stand-in user's, answers
    `/api` from `fixtures/`, fails a route whose page never showed, weighs every route of the router, holding one
    with no budget to the app's largest, and names a failing route's largest scripts and what grew since it last
    passed. True weights in JavaScript, gzipped, against the old reading: the template's `/` 245.7 (242.5),
    `/bonds/US91282CRF04` 255.4 (242.5), `/conventions` 249.7 (242.5); the showcase's `/book` 321.8, `/import` 308.2,
    `/curves`, `/positions`, `/pnl-explain`, `/probe`, `/relative-value` and `/` 491.7 to 498.2, `/blotter` 535.5 and
    `/bonds/ATL000A02` 522.7, against 256.7 for each; the example's 375.9 and the consumer's 176.6, single-chunk apps
    whose reading was right. A shot passes a page whose only console errors are the API's 4xx answers to a query or a
    mutation, which `BasisApp` reports and the page shows, and quotes the first error that does fail it. The filters'
    docs say the route's file imports only types from the generated client. Built on 2026-12-05.
18. **9.18 What the trials found in the library.** 18 agent trials building pages on the template found five places
    where an agent worked around the library, each fixed in the library with a test that fails without it. A form the
    API refused on one field could not be sent until that very field changed, since TanStack Form keeps a 422's
    errors in the fields' submit errors and sends nothing while one holds any: `submitTo` now clears them as the next
    submit starts, so the answer places its own, a change to a field still clears its error and the schema's errors
    still stop a submit. A grid's layout kept in `useState<LayoutFor<Row>>` did not type-check as `onLayoutChange`,
    which gave back a `Layout`: `Grid`, `Pivot` and `Chart` give back a `ChangedLayout<TRow>`, a whole `Layout` that
    names only the rows' columns. A page test of an Arrow dataset decoded its fixture's base64 by hand:
    `fixtureBody(name)` in `@basis/ui/testing` reads a committed fixture as fixture mode does, for the generated
    `get<Operation>MockHandler`, and the show-data skill's page test reads a desk's total from the grid's focused
    cell. A change column drew `<Formatted signed />` in its `cell`, or wrote its sign with a regex: a DataTable
    numeric column and `numberText` take `signed`. And a link in a table's cell gave the router's `Link`
    `text-primary underline`: `TextLink` gives a link in text the theme's look, and `basis/theme-classes` refuses
    colour and decoration classes on the router's `Link`, naming it. Built on 2026-12-05. Not yet: parallax's grid has
    no signed format, since its cells are the Rust engine's text; the refused form's errors go when the next submit
    starts, not when its answer comes, so a submit the schema stops shows none of the API's until it is sent; and the
    show-data skill's page test was run as its parts, the fixture's handler in the example app and the focused cell's
    total in parallax's browser tests, since no app here commits a grouped positions fixture.
19. **9.19 Leftovers the trials and the reviews found.** Five small ones, each checked first. `TextLink` had no
    gallery section, so the gallery's screenshots and axe check never saw it: the navigation and layout page shows it
    after Pagination, in a sentence, focused, in a description list's value and through the stand-in for the router's
    link, with tests of its name, its look, its focus ring and the router's link. `FormCheckboxField` calls
    `field.handleChange` itself where the other fields call `hold`, which is that same call: TanStack Form clears a
    field's submit error inside `handleChange`, so every one of the fifteen form bindings loses the API's error when
    its value changes, as a run of each of the nine newer ones and of the text, amount, select and checkbox fields
    showed, the time field once it is left, as it takes what was typed then; nothing changed. A toast answers
    `getByRole("dialog")` by Base UI's design: the viewport is the polite live region a screen reader announces it
    from, a high-priority one through Base UI's own alert, and the toast itself a dialog, not modal, named by its
    title, that F6 enters to reach its buttons, which a status or an alert may not hold; the README's testing section
    tells a test to name the dialog it means. `eslint/id-length` in app code leaves an object's property keys alone,
    which an API names, as `q` in a call to the generated client, and still refuses a one-letter variable or
    parameter. And the showcase's route tests failed `aria-tooltip-name` in a Node DOM alone: happy-dom lacks the
    browser's rule that hides an element marked `hidden`, so axe read parallax's chart and grid tooltips, empty until
    the pointer rests on a point, as shown; the check adds that rule while axe runs where the DOM lacks it. Built on
    2026-12-05. Not yet: in a Node DOM the showcase's bond route still fails, since its fixtures' bodies are files,
    which only Chromium reads.
20. **9.20 Parallax leftovers the trials found.** Five things the agent trials met in `@basis/parallax`, each with a
    test that fails without its fix. A measure of `{ aggregate: "count" }` with no column type-checked and then failed
    as the view opened, the engine refusing a column named `(none)`: a measure's type names its column unless it is
    `count_all`, which counts the rows, `checkLayout` refuses one from storage or a link before the engine sees it, and
    every layout it refuses is one line, `ERROR The layout is not valid at measures[0]: count needs a column, …`, each
    problem at its place and the last ending in what to write, which a grid, a pivot and a chart show where they showed
    `Invalid layout:` and Zod's lines. `FrameColumn.value(row)` gives a `CellValue`, `{ kind, value }` and its kin,
    which an agent read as a bare number: its docs and the README's new "Read a frame's cells" say so, with how to read
    a number and a text, and `pathValue` for a plain one in a test. Enter on a pivot's focused value opens the rows
    behind it, as a double click does; Space stays the grid's check and toggle. A grid in a page without its
    stylesheet, as a page test that imports none, grew on every resize, its canvas in the box whose height it was sized
    to: the grid now reads that the stylesheet has not placed its scroll, keeps no height and shows
    `ERROR The grid is unstyled, …`, ending in the import. And the grid's digits were 0.83 px wider than the DOM's over
    ten: `@basis/ui`'s `text-sm` has a letter spacing of -0.006em, which the canvas did not draw, so the theme has a
    `--px-letter-spacing` token that `basisTheme` sets to `--text-sm--letter-spacing`, and the grid draws and fits
    columns in it. Built on 2026-12-05. Not yet: the engine's refusal of an aggregate of the wrong type, such as
    `sum does not apply to column fund of type Utf8`, is not an `ERROR` line ending in its fix, a change to
    `ConfigError::AggregateType`'s message in `crates/parallax-engine/src/error.rs` and a rebuild of the wasm; the
    type does not require a weighted mean's weight or a percentile's fraction, since the pivot's measure menu passes
    through a weighted mean with no weight; and charts still draw their labels without the letter spacing,
    as no DOM column sits beside them.
21. **9.21 Checks that pass every right answer.** Round 2's 72 agent trials failed ten hidden checks, and most of
    those failures were the checks'. `amend-trade` wanted its own mock's sentence for the 409; it now wants an alert,
    a status, a dialog or a live region that says the trade changed since it was opened, in the API's words or the
    app's, then the latest version loaded and sent. Every check answers a `GET` it does not test from the app's
    fixtures, then orval's generated handlers, where a 501 failed a page that read the desks or searched the bonds.
    `book-trade` picks the bond a CUSIP search offers, and a check presses a form's save once when the form is in a
    dialog, where it took that dialog for a confirmation. `desk-risk` reads the DOM's tables before parallax's canvas
    grids and each grid for at most 15 seconds, and reaches a canvas cell's drill by pressing points until that cell
    takes the focus, then double-clicking there. `api-v2` accepts a prefetch of the next page, as its README now says,
    and rejects a page that asks for more. Each task may hold `variants/`, the reference changed one way, each to
    pass or to fail a named test; `prove` runs the check on every one, and eight prove the changes, among them a
    Pivot with its own drill. `grade --recheck --tag` grades a round's trials again with the checkout's checks, never
    rerunning an agent, and records the checks' commit and the first verdict, which the report shows beside the new.
    The report counts only ERROR lines of commands that check the app, not `vp run docs`' examples, and calls a
    budget the failed build left unweighed not run. Built on 2026-12-05. Not yet: a Pivot whose layout names `titles`
    drills to no rows at the base the round ran on, since the drill's layout keeps the titles of the measures it
    drops, and `drillLayout` on main keeps them too; a check still finds a canvas cell's point by pressing, about 20
    seconds a grid, as parallax says no cell's place; `amend-trade` rejects a 409 told in words its pattern lacks,
    such as "Your copy is behind"; `prove --verify` prints a passing variant's failed verify but still counts the
    variant as holding, as it does the reference's; and round 2 has not been graded again with these checks: run
    `grade --recheck --tag round2`, then `report --tag round2`.
22. **9.22 Lint an agent can act on.** In round 2's 72 agent trials, lint failed 77 of the 86 failing `vp run verify`
    runs of the six harder tasks. A browser test is named `*.browser.test.ts`, and `.tsx` only when it holds JSX, in
    the README, the show-data skill, the app's `AGENTS.md` block, `fixtureBody`'s and the browser API's `ERROR` lines;
    the lint, which refused a `*.browser.test.tsx` with no JSX in all 12 parallax trials, accepts that name, and still
    refuses any other `.tsx` file with none, and the test run keeps both names to Chromium.
    `eslint/max-statements`, which failed 26 trials in their tests, is off on `*.test.ts` and `*.test.tsx` and holds
    source at ten, as the toolchain page says. `verify`'s lint stage ends the lines of the stock rules agents met most
    in the preset's own fix, in this framework's terms, where Oxlint's help said "Consider …" or named a web page:
    `max-statements`, `max-lines`, `no-await-in-loop`, `no-continue`, `id-length`, `prefer-await-to-callbacks`,
    `no-useless-undefined`, `prefer-top-level-await` on a Zod `.catch`, `no-await-expression-member`,
    `no-array-reduce`, `strict-boolean-expressions`, `no-unnecessary-type-assertion`, `jsx-filename-extension`, and
    the `no-unsafe-*` family, whose line on a value typed `error` says to fix the type error that typed it first. The
    `AGENTS.md` block an app's sync writes opens with the lookups, `vp run docs NAME`, `--search WORDS`, `icons`, `api`
    and `api/OPERATION`, each with what it answers, since 19 of Haiku's 24 trials parsed `openapi.json` by hand first;
    the template's own introduction points at them. The line for `no-await-in-loop` names `eachLimited`, which 9.23
    exports. Built on 2026-12-05. Not yet: `vp lint` run alone
    prints Oxlint's own help, as only `verify` rewrites it; a test's helper in a file that is not `*.test.ts` keeps
    `max-statements`, since the preset tells a test by its name alone; and the stock rules met once or twice keep
    Oxlint's help, a web page where it has none.
23. **9.23 When the API says no.** From the second round of 72 agent trials, where five of six amend-trade agents
    left `ErrorAlert` for an alert of their own to offer "Load the latest version" on a 409, four of them dropping the
    API's words, and import and cancel agents wrote the same helpers by hand. `ErrorAlert` takes `action`, `{ label,
    onClick }`, in place of "Try again", under the API's title and detail as it wrote them, its props taking
    `onRetry` or `action`, never both. `isApiError(error, status)` tells one status apart and types it, named from the
    new `httpStatus`, so `httpStatus.conflict` passes the lint where 409 was a number with no name. "Building a form"
    has "A stale version", the gallery's "A form that sends its version", tested: the form holds the version it
    opened on among its values, a 409 shows the API's words with "Load the latest version", which loads the record and
    resets the form to it, a save resets it to the record saved, and a refetch never replaces what the user typed,
    since TanStack Form follows `defaultValues` only while the form is untouched; `submitTo` leaves the 409 to the
    page and takes no handler for a status. `eachLimited(items, limit, run)` moves from the security paste to
    `@basis/ui/utils`, giving `{ ok, item, value }` or `{ ok, item, error }` for each item in order, never stopping at
    a failure, and the FileImport example books its rows one at a time with it and lists the refusals.
    `cusipSchema()`, `isinSchema()` and `sedolSchema()` refuse with the parse functions' reasons. `FormEntityField`
    takes `minLength`. `Num` and `numberText` show a whole number with no decimals, while `Formatted` and a
    DataTable's column keep their format's decimals, or two, so a column lines up. `sumPrecise([])` is `0`, not `-0`.
    Built on 2026-12-05. Not yet: FileImport says "Imported N rows" of the rows it handed
    to `onImport`, though the API refused some, as it has no way to hear how many the app booked; the shell's own
    status constants (`describe-error.ts`, `query-client.ts`) are not yet `httpStatus`'s; `StatCard` and
    `MetricStrip` show a whole number with two decimals, as before; and the security paste still fails whole when one
    of its searches fails, as it did, rather than naming that identifier among its problems.
24. **9.24 Pages from the server.** All six api-v2 trials built paging over the API by hand, in 5 to 16 calls each:
    two kept the page in `useState`, out of the address, one fetched the next page in a `useEffect`, one restyled
    `PaginationPrevious` with `opacity-50` for want of a disabled state. `DataTable` takes `serverPages`, the API's
    page from 1, its size, its `total`, `onPageChange`, and optionally `stale` and `onPrefetch`: its status line
    counts by the total, `Rows 51–100 of 1,240`, its Previous page and Next page ask for the pages beside, a page past
    the last says so and goes back to the last, the rows of the page before stay on screen and busy while the next
    loads (`Loading rows 51–100 of 1,240`), and it sorts, filters and exports nothing of its one page. A paged mode
    rather than a composition with `Pagination`, since the table then works out the count and the ends from the
    total, which an app wrote wrong or not at all. `pageSearchSchema()` keeps the page in the address as `page`,
    absent on the first and for one it cannot read, extending a FilterBar's schema, and `usePageSearch` reads it and
    moves a page in a history entry of its own; a FilterBar's change goes back to the first page. `onPrefetch` hears
    the page a button would go to as the pointer rests on it or the focus reaches it, so the README's page fetches
    it with `queryClient.query` then, with no effect, no page fetched that the trader does not move towards, and no
    route loader, which would put the generated client in `src/routes.ts`. `PaginationPrevious` and `PaginationNext`
    take `disabled`: a link drops its address and its tab stop and keeps the link role with `aria-disabled`, and one
    given `onClick` alone is a button, which keeps its focus. The gallery's "DataTable of the API's pages" is the
    README's "A list the API pages", tested in Chromium, with how a page test answers page 2; the build-a-page skill
    points at it. And every change-page trial went over its route's budget by adding a FilterBar, about 41 kB: its
    range of days and range of numbers now load in one chunk of their own when a filter of either kind is in the bar,
    their fields holding their label and space meanwhile. On the showcase's `/import` with a bar of text and a choice,
    `vp run budget` read 336.0 kB against 349.6 kB, 13.6 kB less; the other routes grew 1.7 to 2.8 kB as the app's
    shared chunks divided further, and `/blotter`, with both ranges, 5.1 kB, where two chunks, one for each range,
    had cost about twice as much. Built on 2026-12-05. Not yet: the page size is a constant of the page, not in the
    address, and the table offers no choice of it; a sort sent to the API (`serverPages` turns the headings' sort
    off); the selection holds only the page's rows; the multiple choice's Combobox, the next largest part of a bar,
    still loads with every bar; and api-v2's check rejects a page that fetches the next page on rendering, which
    `onPrefetch` does not, but nobody has run it on the README's page.
25. **9.25 What a test needs to know.** From the round-two agent trials, where 46 trials made 174 reads of the
    library's built files and 52 of them followed a `vp run docs` of the same name, which answered the name but not
    the shape. A class now prints its properties, how it is made and its methods: `vp run docs ApiError` gives
    `status`, `problem` and the `Problem` it holds, whose fields a loose Zod object and one schema extending another
    now list, and an example that narrows an unknown error; a constructor marked `@internal`, as `FormatError`'s, is
    left out. A component's `@controls` doc tag lists the role and accessible name of each control it renders, which
    `vp run docs` prints under "In a test": DataTable's selection, sorting, row actions, filter, pages and status
    lines, FilterBar's, FileImport's, EntityPicker's and SecurityPicker's, MultiSelect's, Dialog's, AlertDialog's and
    Sheet's, the Toaster's, whose close button Base UI hides until the toasts are entered with F6, Pagination's,
    Tabs', and Field's and FormTextField's error text; `tests/control-names.test.tsx` renders each in a Node DOM and
    finds every name its docs list, and fails on a component given the tag without a scene. `vp run docs` ends with
    `@basis/ui/testing`'s helpers, a module of few functions lists each with what it is for, Testing Library's
    re-exports say how a test uses them, and `mockApi`, `fixtureBody`, `renderApp` and `workbookFile` print an
    example. `vp run shot` takes `dblclick:TARGET`, a point `@X,Y` in the element for a cell a canvas draws, and
    `upload:FILE` or `upload:TARGET=FILE`, a file of the app chosen in a file input by its label, hidden or not, or in
    the chooser a button opens, its missing file failing before the page opens. `vp run fixtures show NAME` prints a
    fixture's columns, row count and first rows, of an Arrow body or a JSON list, with `--sum COLUMN --by COLUMN` an
    exact total by group and `--distinct COLUMN` a column's values; `@basis/ui` depends on apache-arrow for it, the
    version parallax brings, imported by that command alone. Built on 2026-12-05. Not yet: function examples, as
    `mockApi`'s and `ApiError`'s, are not compiled as the components' are, since several import an app's generated
    client; `@controls` covers the fourteen components the trials queried, not every component; the controls test
    runs in happy-dom, so a name that only a real browser computes differently would pass it; a canvas cell is reached
    by a point read from the picture, not by its row and column; and `fixtures show` reads no Arrow body larger than
    memory holds, nor a record's body in `.fixtures/` that a newer `openapi.json` has left behind any differently.
26. **9.26 Scaffolds for an edit, and a drill a test can find.** Round 2 of the agent trials rewrote by hand what the
    scaffolds wrote in five places, and met two things in `@basis/parallax`, each with a test that fails without its
    change. `vp run new form` for a PATCH or a PUT at a path with a parameter wrote a form for a new record: it now
    opens on the record, read with the GET at the same path, else the one that answers the same schema with the same
    path parameters, shown through `QueryState` and keyed by the record's version, each field starting at the record's
    value; a required `version`, `etag` or `revision` the record holds has no input, the schema leaves it out with
    `.omit`, and the form sends it back as it read it. Its test opens on the GET's fixture,
    `fixtures/NAME-current.json` unless one in `fixtures/` answers it, and saves; with no GET that reads the record it
    fails with one `ERROR` line ending in the fix. A price went to `FormPrice32Field` by `x-basis-format` alone; it also
    goes by `format: price32`, and by a name that says 32nds, never a plain `price`, which may be decimal. A form
    copied each field's API description into its help text, words for the API's clients, as "a fraction: 0.0425 is
    4.25%" over a field typed in percent: OpenAPI has no mark of text for the user, so the description stands in a
    JSX comment above the field and the README says to write a description where the user needs one. A table named
    its rows by a composite of identifiers, which every trial replaced with the trade's id: `getRowId` is `rowKey`,
    which reads the primary key and says in a comment which property and why, the path parameter of the GET that reads
    one row first. A page of one record was titled by the route's name alone: its title and breadcrumb carry the
    record's key from the loaded record, the route's value until it loads, and its test finds that heading. In
    parallax, `drillLayout` took a `Layout`, so a page holding `LayoutFor<Row>` parsed it first: it takes
    `LayoutFor<TRow>` and gives `ChangedLayout<TRow>`, with a type test. The pivot's settings were "Pivot settings"
    whatever its `label`, so two pivots on a page had the same; they are named `${label} settings`, "Pivot settings"
    without one. The show-data skill and the README say a grouped pivot opens collapsed unless `expand_depth` is set,
    and that a value drills on a double click or Enter, which 9.20 built. The default of no levels open stays, the
    engine's in Rust and TypeScript alike: with one row grouping a pivot's groups hold no rows below them, so it shows
    every group already, and with several over many rows it opens at a summary. Built on 2026-12-05. Not yet: an
    ETag the API wants in an `If-Match` header, rather than the body, is not sent, since the generated client takes no
    header per call; a version is found only by its name; a change whose record no GET reads still fails rather than
    writing the form for a new one, which may be what the change means; an edit form opens at a record's values only
    for fields of the same name and kind, so a field renamed between the record and the body starts empty. `drillLayout` kept the pivot's `titles`, so a title of a
    measure, as `sum(market_value)`, named a header the flat view lacks and the engine refused the drill, as a trial
    found and worked around; it now leaves out the titles of the pivot's measures.
27. **9.27 Ink.** A light and dark desktop theme with blue actions, separate shadows for buttons and fields,
    and monospaced numeric cells. The picker, gallery, contrast checks and theme generator include it. Built on
    2026-12-11.
28. **9.28 Remote development.** Prebundle browser dependencies for `vp dev`, negotiate response compression,
    load fixture records and fallback handlers on demand, and cancel abandoned requests. Built on 2026-12-11.
29. **9.29 Analytics and component contracts.** Ship `@basis/ui/analytics` with the worker, keep the legacy
    imports, separate page filters from grid edits, type dataset keys and chart fields, protect form drafts,
    and count worker WebAssembly in route budgets. Built on 2026-12-11.
30. **9.30 TypeScript grid and pivot prototype.** Run the same canvas components over a TypeScript worker
    and compare both engines on 250,000 rows. The [experiment](spikes/typescript-worker.md) includes
    an interactive preview, checks against the production engine and the decision. Built on 2026-12-12.
31. **9.31 A reproducible pack and a green cold CI.** Two packs of one checkout gave `@basis/ui`'s tarball different
    hashes: one wildcard among the entry points made tsdown expand the whole list in the order the directories
    answered, and Rolldown places imports by that order. The configuration now expands and sorts the codemods itself, a
    test refuses a wildcard among the entries, and the UI job's `vp run @basis/ui#check-pack` builds twice and compares
    every file. CI on `main` had failed four pushes running. The example's synced files are put back, with a test
    that checks them as committed. Parallax's Serde pins move past three advisories and the yanked releases. The grid's
    and the demo's screenshots are recorded again for the zero line on a signed data bar and the page's new header.
    The template's jobs now run when the engine changes, and CI's downloads retry and time out. Built on 2026-12-12.
    Not yet: the workflow changes have run on no hosted runner; six jobs still build the engine each; and a tarball
    made from a clean checkout needs the Rust toolchain, since packing builds analytics.
32. **9.32 Windows sign-in against a synthetic directory.** `@basis/ui/testing` gains `syntheticDirectory`, 4,000
    invented people in one org chart with 343 nested groups and one person in 286 of them, and
    `simulatedTokenEndpoint`, which answers `windowsSignIn` as a token endpoint would. The tests sign in every person
    and the edge accounts: no groups, no name, no email, a long name, a disabled account and an unknown one. They found
    and fixed a refusal at startup shown as "Something went wrong", a renewal that answers another person leaving the
    old name and cached data on screen, a 431 with no explanation, blank and repeated roles, a token answer that is
    not JSON, a failing local storage ending sign-in, `fakeSignIn` overflowing the stack on a large payload, and a
    long name overflowing the sidebar. The user menu shows the full name and email when open. A token naming 286
    groups makes a 9,484-byte `Authorization` header, over the 8 kB many proxies allow, so the shell reports
    `sign-in.large-token` once, and the token endpoint should send application roles. All of this is simulated. In an
    isolated test domain, Edge on a joined Windows client sent Kerberos on the adapter's own request without a prompt.
    Built on 2026-12-12. Not yet, each **(work)**: the firm's token endpoint and its claims, its proxies' header
    limits, a real user in 275 or more groups, and a Citrix desktop, as [the facts page](design/facts.md#not-yet-verified)
    lists.
