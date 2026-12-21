# Design

basis-ui is what the firm's web UIs are built on: `@basis/ui` and its `@basis/ui/analytics` entry. AI agents write most
of the firm's apps, so the aim is that every app comes out alike and that checks, not people reading diffs, say whether
a change is right. This page says how it is built and why. [Decisions](decisions.md) gives the dated choices, and
[the guide](../packages/ui/README.md) is for people building an app.

## Who it is for

- Desktop apps for a fixed-income desk, in Chrome and Edge 144 or later, on Citrix desktops with no GPU. A session is
  thought to have 4 virtual CPUs and 16 GB. Nothing is built for phones, touch or Safari.
- An app calls a basis API through a client generated from the API's `openapi.json`.
- Each app is a repo of its own, on its own version of the package.

## The rules that shape it

1. **An app cannot make a component look different.** The lint refuses restyling, raw colours and one-off values. A
   component that lacks something is changed here, where every app gets it.
2. **An error says how to fix it.** A message an app can meet is one line that starts with `ERROR`, gives the reason and
   ends with the fix.
3. **Say only what is there.** `packages/ui/tests/docs.test.ts` fails when a guide or a message names an import, task or
   link that does not exist.
4. **A wrong number is worse than no number.** The engine refuses what it cannot answer exactly, and nothing is summed
   unless a layout asks.
5. **Small.** One theme, one chart library, one component base. A part ships when an app needs it.

## `@basis/ui`

Source is in `packages/ui/src`:

| Folder       | Holds                                                                                    |
| ------------ | ---------------------------------------------------------------------------------------- |
| `components` | The components, on Base UI and Tailwind, compiled with the React Compiler                |
| `shell`      | `BasisApp`: the query client, sign-in, telemetry, error display                          |
| `api`        | The fetch the generated client calls, problem details, form errors                       |
| `format`     | The one number and time formatter, which the analytics' Rust formatter matches           |
| `styles`     | `theme.css`, the theme's values, edited by hand; `styles.css`, which apps import         |
| `preset`     | The Vite+ configuration: lint rules, fixture mode, the client generator, the test set-up |
| `testing`    | Testing Library, `renderApp`, `mockApi`, `checkRoutes`                                   |
| `fixtures`   | The fixture format and the handlers that answer from it                                  |
| `markdown`   | The renderer for untrusted Markdown                                                      |
| `editor`     | Monaco, loaded only by an app that imports it                                            |

**Numbers.** An API sends doubles, and rates as fractions. They are rounded once, for display, by one rule: 15
significant digits, then half away from zero. Rust and TypeScript share the test cases in
`packages/parallax/crates/parallax-engine/tests/fixtures/format.json`.

**Theme.** Ink, light at `:root` and dark at `.dark`. The user picks the mode, density and motion, kept in a cookie. No
blur or backdrop filters, since a Citrix desktop draws on the CPU.

**Sign-in.** Windows authentication at a token endpoint, which answers with a JWT that every API request carries. The
API checks the token and decides what the user may do; the page only reads the roles to choose what to show.

**Fixture mode.** `vp dev` answers `/api` from files, so an app runs and is tested with no backend. The preset starts it
from `index.html`, so an app holds no code for it.

## `@basis/ui/analytics`

The source is `packages/parallax`, called Parallax. Its build is staged into `packages/ui/analytics` and ships in the
same tarball, so an app installs one package and needs no Rust.

- `crates/parallax-engine` filters, groups, sorts, totals and formats, and reduces a chart's data to pixels.
  `parallax-session` keeps views; `parallax-protocol` holds the messages; `parallax-export` writes CSV;
  `parallax-wasm` wraps them for the browser.
- `src` is the React layer. It draws the grid, pivot and charts on a canvas from the frames the engine sends.
- The engine runs in a Web Worker, so a pivot never blocks the page. WebAssembly memory grows and never shrinks: ending
  the worker is what frees it.
- Messages are protobuf, so the Rust and TypeScript sides are generated from one description.
- A table holds at most 500 MB of Arrow, about 1,000,000 rows of 40 columns, and 10,000,000 rows. A larger load is
  refused before it starts. A load past the engine's memory ends the worker, which fails each view and starts again.
- The DuckDB comparison tests judge the engine's numbers.
- A canvas is invisible to a screen reader, so the grid speaks its focused cell and each chart has a text form.
- Charts are the kinds a fixed-income desk uses. Curve fits, durations and attribution are the API's; the chart draws
  the columns it is given.

Rust runs only where it was measured to win: the engine, chart reduction and export. Components, forms and JSON stay in
TypeScript.

## How it is checked

CI builds the package twice and compares every file, runs both packages' tests in Chromium, runs the Rust and
WebAssembly tests, and builds and tests `showcase`, `gallery` and `consumer` against the built package. The showcase
matters most: it is the only check that uses the analytics as an app does.

Unit and DOM tests prove behaviour. Take a screenshot to look at when the change is visual; commit none.

## Not yet verified

These need the firm's desktops or services:

- that `vp` installs on a Citrix desktop without admin rights, on Windows and in WSL, and that its commit hooks install
  on a fresh clone;
- that 1,000,000 wide rows load, sort and scroll fast enough there, how much memory a tab may use, and how long the
  engine takes to download and start;
- that display scaling leaves the canvases' text sharp, and whether Windows has animations turned off;
- that the firm's browsers are version 144 or later;
- that Chrome and Edge answer the token endpoint's Negotiate challenge without a prompt. That needs its host in the
  intranet zone or in `AuthServerAllowlist`, and CORS with credentials if it is on another origin;
- the token endpoint's address, answer and claim names, which are `windowsSignIn`'s options;
- that the APIs and proxies accept the `Authorization` header of a user in hundreds of groups, which can pass 8,192
  bytes;
- that the firm's apps share a parent domain, for the preferences cookie;
- an app under a Content-Security-Policy.
