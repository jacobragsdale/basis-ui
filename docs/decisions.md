# Decisions

The design was agreed on 2026-11-06, in the brainstorm that produced basis; this page records the UI's decisions and
their reasons, and [the roadmap](roadmap.md) gives the build order. Each decision is listed newest first, with the page
of the design it concerns, which says what is true now.

## Decided

- 2026-12-13, [The theme](design/theme.md#the-theme). Ink is the only theme. The maintainer decided that
  `@basis/ui` ships exactly one theme, so `default`, `desk`, `high-contrast` and `editorial` were removed and Ink
  sits at `:root`, with `.dark` for its dark mode. `themeNames` is `["ink"]`, so the user menu offers no choice of
  theme; light and dark, the density and the motion stay the user's. A cookie or an app's declared default that
  names a removed theme reads as Ink. This replaces the decision of 2026-12-11 to ship Ink as a selectable theme and
  that of 2026-11-09 to ship several themes.

- 2026-12-12, [Packing @basis/ui](design/toolchain.md#packing-basisui). The entry list holds no wildcard, and the
  UI job builds the core twice and compares every file. Packing the tarball twice in the ordinary tests would add Rust and an analytics build to them.

- 2026-12-12, [The app shell](design/shell.md#the-app-shell-and-sign-in). A sign-in adapter tells the shell when
  the user changes, through the optional `SignIn.onUserChange`. A renewal can answer another person, and the shell
  then kept the old name and cached data. The shell reports a token over 8 kB to telemetry and sends it unchanged,
  since which roles a user holds is the token endpoint's to decide. The user menu shows the full name and email,
  since its trigger now truncates.

- 2026-12-11, [Analytics](design/parallax.md#analytics-in-basisui). Apps install one UI package and import
  the grid, pivot and charts from its analytics entry. The Rust build stays separate so UI checks can run
  without Rust. The compatibility package shares the same provider and worker code.

- 2026-12-11, [The theme](design/theme.md#the-theme). Ink ships as a selectable theme for dense desktop work.
  Light and dark share the same measurements so a mode change keeps the table and its controls in place.
  The public package uses bundled fonts and carries no firm logo.

- 2026-12-07, [Components](design/components.md#components): Read-only Markdown and CodeView on `@basis/ui/markdown`,
  with 7 OKLCH syntax tokens derived from the existing ramps and `Accept`-driven binary `Blob` support in `apiFetch` and
  Orval. Putting Markdown on its own subpath adds 0 bytes to apps that do not import it; `mermaid` stays an app-side
  opt-in passed via `diagrams={() => import("mermaid")}` ([the Mermaid spike](spikes/mermaid.md)).
- 2026-12-04, [The problem](design/scope.md#the-problem): basis-ui is for the firm's desktop apps and nothing else. The
  decision reverses those of 2026-11-28, that basis-ui serve picture-led apps as well, and of 2026-11-29, that an app
  open on phones take a phone's layout: step 9.1 removed the picture components, the phone's layout, the swipes, and the
  `gallery` theme with its serif. The commit before it is tagged `pre-work-scope`, and an app outside the firm that used
  them stays on the packages packed from that commit. Board and the Workbench components stay, since they came from
  work-bound tools and a dense operations page uses them.
- 2026-11-28, [The theme](design/theme.md#the-theme): The default theme's look. The maintainer took that look on
  2026-11-28 (step 8.1), from research into the design languages people praise, Linear's, Vercel's Geist, Radix's and
  Carbon's among them: calmer greys than Tailwind's slate, a brand less saturated than a stock royal blue, a firmer type
  hierarchy, tracking by size, shadows in layers, and corners that nest.
- 2026-11-28, [Parallax](design/parallax.md#analytics-in-basisui): Parity with the Angular layer retired. The Angular
  screenshots and the pivot canvas that the React layer's parity specs compared with were kept beside those specs until
  2026-11-28, when the maintainer retired parity with the Angular layer: the design refresh (step 8.1) changed the
  canvases' colours on purpose, and the React layer's own screenshots guard them against drift.
- 2026-11-13, [Deploying](design/serving.md#deploying): An app's deploy. The deploy path is the app's: the maintainer
  decided on 2026-11-13 that an app writes its own Dockerfile and pipeline, and that deploying is out of basis-ui's
  scope, after a review found that the managed files locked an app out of its registry, base image, user and pipeline,
  and that the pipeline had never run.
- 2026-11-13, [The app shell and sign-in](design/shell.md#the-app-shell-and-sign-in): Sign-in is Windows authentication,
  so that the firm's backends share one system.
- 2026-11-13, [Numbers](design/numbers.md#numbers): A rate needs its unit, since `25` once committed 2,500% with no
  hint.
- 2026-11-11, [The gallery](design/testing.md#the-gallery): Few screenshots, in place of step 6.2a's matrix of every
  section in every theme, mode and density, 1,200 pictures that cost on every change.
- 2026-11-09, [The theme](design/theme.md#the-theme): Several themes, and a look of the default's own. The maintainer
  chose this on 2026-11-09, where there had been one theme: `@basis/ui` ships several themes from one typed generator,
  each held to [the checks](design/theme.md#the-theme) the theme's page lists, so that a desk that lives in the grid can
  choose a dense, dark-first theme and a user who needs it one of high contrast, while every app still looks alike,
  since the themes are the library's and not an app's. The default theme gets a look of its own, decided the same day,
  since the components read as shadcn's defaults: status colours with their own lightness, a neutral whose tint shows,
  elevation that reads, a dark primary that is not pastel, and a considered look for numbers.
- 2026-11-09, [The toolchain](design/toolchain.md#the-toolchain-at-its-strictest): Six lint rules loosened in app code,
  and the holes probes found closed, since a table page failed all six without a UI bug among them, and each failure
  costs an agent a round.
- 2026-11-09, [Parallax](design/parallax.md#analytics-in-basisui): The grid's target. On 2026-11-09 the maintainer set
  the grid's target at 1,000,000 wide rows, fast, still with no server and no threads, since the grid it replaces
  manages about 200,000 rows, so a limit of 150,000 is a step back from it.
- 2026-11-09, [Parallax](design/parallax.md#analytics-in-basisui): The grid's rich cells, context menu and saved
  views, so that a desk reads magnitude and status at a glance and keeps the layouts it builds.
- 2026-11-09, [The gallery](design/testing.md#the-gallery): The accessibility check's library. The maintainer approved
  `axe-core` for it on 2026-11-09.
- 2026-11-08, [The theme](design/theme.md#the-theme): Motion. The maintainer asked for this motion on 2026-11-08, where
  the sidebar had folded at once.
- 2026-11-08, [Serving the build](design/serving.md#serving-the-build): Precompressed builds. The maintainer asked for
  it on 2026-11-08, finding the demos slow when served uncompressed.
- 2026-11-08, [Numbers](design/numbers.md#numbers): No sums by default, since most of a desk's numbers, its prices,
  yields, spreads and durations, do not add.
- 2026-11-07, [Numbers](design/numbers.md#numbers): Every number an API sends is a double. The maintainer set this rule
  for the whole firm on 2026-11-07, so it binds basis and ctzd as well, and basis's contract changes to match (basis's
  step 2.11).
- 2026-11-07, [The user's preferences](design/shell.md#the-users-preferences): Compact is the default density.
- 2026-11-07, [The toolchain](design/toolchain.md#the-toolchain-at-its-strictest): Nine lint rules off or loosened,
  because they banned plain language features or forced file splits, and five more the same day, for obstructing
  basis-ui's own code without catching a bug.

## Decided against

| Date       | Option                                                                | Why not                                                                                                                                                                                                                                                                            | Page                                                |
| ---------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| 2026-12-04 | A phone's layout                                                      | The maintainer's call on 2026-12-04: the firm's users sit at Citrix desktops. A narrow desktop window still takes the sidebar as a sheet below `md`. AppShell's `phoneTabs`, built in step 8.5, left in step 9.1.                                                                  | [The problem and the scope](design/scope.md)        |
| 2026-12-04 | Picture components                                                    | The maintainer's call on 2026-12-04: the firm's apps are data-led. `Picture`, `PictureCard`, `PictureWall`, `Lightbox`, `Swatch`, controls' `variant="overlay"` and the `gallery` theme left in step 9.1.                                                                          | [The problem and the scope](design/scope.md)        |
| 2026-12-04 | Touch, Safari and WebKit                                              | The maintainer's call on 2026-12-04: the firm's users work in Chrome and Edge with a mouse and keys. Nothing is built, tested or reviewed for them; swipes and the coarse-pointer rules left in step 9.1.                                                                          | [The problem and the scope](design/scope.md)        |
| 2026-11-09 | A theme per app, and themes a user edits                              | Every app looks alike: the themes are the library's, and the user picks among them. Several themes left this row on 2026-11-09, when the maintainer chose to ship them.                                                                                                            | [The theme](design/theme.md)                        |
| 2026-11-07 | Oxlint JS plugins other than `@shadcn/lint` and Vite+'s own           | Alpha. basis-ui uses the rules Vite+ ships, including the `vite-plus/oxlint-plugin` its template enables, plus the one plugin that checks the design system.                                                                                                                       | [The toolchain and the stack](design/toolchain.md)  |
| 2026-11-07 | Copying components into each app, shadcn's usual model                | The copies drift apart, and a fix reaches none of them. The package ships the components, and `no-restyle` keeps them alike.                                                                                                                                                       | [Components](design/components.md)                  |
| 2026-11-07 | Recharts, and shadcn's Chart on it                                    | Parallax draws every kind of chart needed, by the grid's number and time rules; a second chart library means a second look and a second formatter. It stays the fallback if spike 0.3 finds chart-only pages too slow.                                                             | [Parallax, charts and Rust](design/parallax.md)     |
| 2026-11-07 | React Hook Form                                                       | It is on the React Compiler's list of incompatible libraries.                                                                                                                                                                                                                      | [The toolchain and the stack](design/toolchain.md)  |
| 2026-11-07 | Sonner                                                                | Base UI ships a toast, and shadcn added one for Base UI in July 2026.                                                                                                                                                                                                              | [Components](design/components.md)                  |
| 2026-11-07 | React Aria as a second component base                                 | shadcn has supported it since July 2026, but one base keeps every component alike, and Base UI is shadcn's default.                                                                                                                                                                | [Components](design/components.md)                  |
| 2026-11-07 | Blur and backdrop filters                                             | Citrix desktops draw on the CPU.                                                                                                                                                                                                                                                   | [The theme](design/theme.md)                        |
| 2026-11-07 | Rust for components, forms or JSON                                    | No win to measure: the page's DOM work stays in JavaScript either way, and `JSON.parse` is native.                                                                                                                                                                                 | [Parallax, charts and Rust](design/parallax.md)     |
| 2026-11-07 | Decimal strings for API numbers, and rates in percent or basis points | The maintainer's call on 2026-11-07, for the whole firm: one number type, a double that the UI rounds once at display by parallax's 15-digit rule, and one unit for rates, the fraction. Exact decimals stay inside parallax's sums, and `@basis/ui`'s `Decimal` class is deleted. | [Numbers, dates and forms](design/numbers.md)       |
| 2026-11-07 | Starting fixture mode from each app's entry module                    | Every app would carry the same lines, and one without them would call nothing in `vp dev`; the preset starts it from `index.html`.                                                                                                                                                 | [Seeing the UI and testing](design/testing.md)      |
| 2026-11-06 | Staying on Angular                                                    | The maintainer's call. The measured evidence is thin either way: in DesignBench, Claude 3.7's Angular compiled less often than its React when writing a page from scratch (0.69 against 0.95), and almost as often when editing one (0.91 against 1.00).                           | [The problem and the scope](design/scope.md)        |
| 2026-11-06 | A UI inside basis, or a UI in an API's repo                           | Each repo has one toolchain, and each project one language.                                                                                                                                                                                                                        | [The problem and the scope](design/scope.md)        |
| 2026-11-06 | A command of basis-ui's own                                           | Vite+'s `vp` already runs checks, tests and tasks; the preset adds the rest as `vp run` tasks.                                                                                                                                                                                     | [The preset's tasks and a UI repo](design/tasks.md) |
| 2026-11-06 | typescript-eslint                                                     | It does not support TypeScript 7, which ships no compiler API; its maintainers closed the request as not planned until TypeScript 7.1's API lands.                                                                                                                                 | [The toolchain and the stack](design/toolchain.md)  |
| 2026-11-06 | Prettier                                                              | Oxfmt ships with Vite+.                                                                                                                                                                                                                                                            | [The toolchain and the stack](design/toolchain.md)  |
| 2026-11-06 | Bun                                                                   | Vite+ already installs packages (`vp install`) and manages Node (`vp env`); `bun test` has no browser mode; Vitest under Bun has open worker failures.                                                                                                                             | [The toolchain and the stack](design/toolchain.md)  |
| 2026-11-06 | MCP servers                                                           | Every agent reads MCP settings from a different file.                                                                                                                                                                                                                              | [The preset's tasks and a UI repo](design/tasks.md) |
| 2026-11-06 | Rejecting unknown fields in API responses                             | A UI and its API deploy separately; a UI that rejected a new field would break on every additive change.                                                                                                                                                                           | [The toolchain and the stack](design/toolchain.md)  |
| 2026-11-06 | Parallax's server                                                     | The engine alone holds the tables in the browser: it loaded 2,000,000 trades with its limit lifted on 2026-11-09, and its target is 1,000,000 wide rows. Every app would have deployed a server beside it.                                                                         | [Parallax, charts and Rust](design/parallax.md)     |
| 2026-11-06 | Storybook visual tests, Argos, Lost Pixel                             | Storybook's visual tests send stories to Chromatic's cloud, Argos's maintainers do not support self-hosting, and Lost Pixel was archived in April 2026. Playwright compares screenshots locally.                                                                                   | [Seeing the UI and testing](design/testing.md)      |
| 2026-11-06 | @hey-api/openapi-ts                                                   | It lists `typescript` as a peer, and TypeScript 7 ships no compiler API. orval also depends on TypeScript 6 since 8.45, but runs with it overridden to 7 (spike 0.2); hey-api was not tried that way.                                                                              | [The toolchain and the stack](design/toolchain.md)  |
