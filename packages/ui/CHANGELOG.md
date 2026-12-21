# Changelog

What changed in `@basis/ui` and `@basis/parallax`, which release together, newest first, in the words an app's agent
needs: what changed, and what to do about it. `vp run docs ui/changelog` prints it in an app, and `vp run upgrade`
prints the entries between the installed version and the new one. It starts with the version after 0.0.0; nothing
before is listed. Each release is a heading, `## VERSION - YYYY-MM-DD`, below `## Unreleased`, what is merged and not
yet released; each entry is a bullet, its other lines indented by two spaces, ending with "What to do:" when it asks
anything of an app.

## Unreleased

- Packing `@basis/ui` twice from one checkout with one toolchain now gives the same files: the order of the imports
  in `dist/preset` no longer varies between builds. What to do: nothing in an app. A repo that packs `@basis/ui`
  from source at a pinned commit removes any step that reorders imports, packs on a machine with parallax's Rust
  toolchain and records the new tarball's integrity hash.
- `windowsSignIn` follows a renewal that answers a different person: `useUser()` updates, cached responses are
  dropped and `basis:sessionchange` is raised. A refusal at startup shows "Could not sign in" with the reason,
  told apart for a 401 and a 403. What to do: nothing, unless the app has its own `SignIn` adapter that can change
  user on renewal, which then implements the optional `onUserChange`.
- The shell sends one `sign-in.large-token` telemetry event when a token makes the `Authorization` header longer
  than 8,192 bytes, and explains a 431 response. What to do: if the event appears, ask the token endpoint's owner to
  send application roles in place of every directory group.
- The user menu truncates a long name and shows the full name and email when open. Blank and repeated roles are
  dropped, and a local storage that fails no longer ends sign-in. What to do: nothing.

- Grid, Pivot, Chart and their worker now ship in `@basis/ui/analytics`. The existing `@basis/parallax` package
  forwards to the same entry. Use `defaultLayout` for grid-owned edits and `externalFilters` for page filters.
  Check keys and chart columns against your row types. What to do: run `vp run sync` after changing imports
  and give routes that load WebAssembly a `wasm` allowance in gzipped kB.
- DataTable follows the row link on Enter even with custom cells. Server pages reject local filtering, sorting,
  paging and CSV export. What to do: put export on `serverPages.onExport` and apply filters and sorts in the API.
- Restoring a draft keeps a checkpoint. Discard cancels pending saves. What to do: call `discard()` after a
  successful submission, and leave the checkpoint intact when validation fails.

- Ink is the only theme. The `default`, `desk`, `high-contrast` and `editorial` themes are removed, and Ink now sits
  at `:root`, with `.dark` for its dark mode. Ink uses stepped navy or cool grey surfaces, blue actions, Barlow
  headings, monospaced numeric cells and distinct shadows for buttons, pressed controls and fields; its controls are
  taller than the old default's (24, 28, 32 and 36 px compact; 26, 30, 36 and 40 px comfortable). `themeNames` is
  `["ink"]`, so the user menu no longer offers a theme. A preferences cookie or `data-default-preferences` that names a
  removed theme, such as `dark.compact.full.desk`, keeps its mode, density and motion and shows Ink; the cookie is
  written with `ink` the next time the user changes a preference. `vp run shot --theme` takes only `ink`. What to do:
  replace a removed theme's name in `index.html`'s `data-default-preferences` and in any `Preferences` the app builds
  (`theme: "default"` becomes `theme: "ink"`, or `defaultPreferences.theme`); drop `--theme desk` and the like from
  scripts; record the app's `vp run shot` baselines again, since every page changes look.

- Fixture mode no longer holds a second copy of each response in the browser's memory: it cancels the copy MSW's
  worker makes for its life-cycle events. A dataset answered from a fixture's `body_file` takes about half the memory
  to load, and a request the page aborts stops downloading. What to do: nothing.
- Faster `vp dev` cold loads across `@basis/ui/preset` and `@basis/ui/fixtures`: React Compiler Babel now excludes
  prebuilt `dist/` outputs so workspace builds of `@basis/ui` and `@basis/parallax` are never re-transformed or
  inflated in dev; `vp dev` pre-bundles `@basis/ui` and imported runtime subpaths via `optimizeDeps.include` instead of
  serving 500+ individual module files; `vp dev` compresses JS, CSS, JSON, SVG, Arrow and WebAssembly responses over
  1 KB on the fly with brotli or gzip; and fixture mode defers fixture JSON bodies on demand through
  `__basis/fixture-body/` while lazily importing `src/api/generated/client.msw.ts` (and `@faker-js/faker`) only when
  no fixture matches. What to do: nothing required for existing apps.
- Desktop UX, financial safety, and accessibility refinements across `@basis/ui` and `@basis/parallax`:
  diverging `heat()` polarity now matches Parallax (negative = red, positive = blue, with `invert` override),
  `checkTheme` verifies sequential monotonicity and diverging CVD separation, signed Parallax data bars draw a
  zero-axis line, Windows High Contrast (`forced-colors`) borders and Canvas system-colour overrides are built in,
  re-sign-in failures surface retryable toasts, dropped mutations warn of uncertain outcome, `apiFetch` accepts
  `idempotencyKey`, Citrix repaint animations (`animate-pulse`, backdrop fades) are removed and lint-banned, and
  `basis/no-vague-dialog-action` rejects vague confirmation labels (`OK`, `Yes`, `Confirm`, `Submit`, `Continue`) on
  `AlertDialogAction`. New exports include `MarketStatusBadge`, `useFormDraft`, `FormErrorSummary`,
  `focusFirstInvalidField`, `toastUndo`, `useLivePolling`, `usePageCommands`, `useInstrumentChannel`, `HelpTooltip`,
  `AuditDiff`, and `MakerCheckerBanner`. `TypedConfirmDialog` supports async `onConfirm`, `summary`, `variant`, and
  `cancelLabel`; `Button` adds `pending` and `disabledReason`; `DataTable` adds `rowHref`, `onRowActivate`, and
  roving-tabindex keyboard navigation; `MasterDetailItem` adds `href`; `FileImport` adds Excel clipboard paste,
  problem-row CSV export, `allowPartial`, and CSV formula-injection warnings; `CommandPalette` supports page commands,
  `searchEntities`, MRU recents, and a 100-item cap; `ShortcutProvider` adds two-key chords, browser-reserved combo
  warnings, and a WCAG 2.1.4 single-key toggle; `BasisApp` reports sampled INP/CLS/LoAF Web Vitals to `Telemetry`; and
  `Grid` adds header right-click menus, `staleAfter`, `batchActions`, key-pinned active cell selection, keyboard cell
  tooltips, click-to-copy status readings, and a `"Reset layout"` action. What to do: nothing required for existing
  apps; if your app relies on the previous `heat()` diverging polarity, pass `invert: true`, and replace any vague
  `AlertDialogAction` labels with concrete verbs.
- Read-only `Markdown` and `CodeView` ship on a new subpath export, `@basis/ui/markdown`, backed by 7 OKLCH syntax
  tokens derived from the existing theme ramps (`syntax-comment`, `syntax-keyword`, `syntax-string`, `syntax-number`,
  `syntax-type`, `syntax-added`, `syntax-removed`). `Markdown` supports GFM tables, task lists, GitHub Alerts,
  footnotes, `<details>`, safe link/image URL policies, authenticated archive image loading (`loadImage`), and opt-in
  viewport-gated Mermaid diagrams via `diagrams={() => import("mermaid")}` (`mermaid` is allowed in an app's
  `package.json`). `CopyButton` now guards missing `navigator.clipboard` on plain-HTTP hosts. What to do: nothing
  unless your app renders Markdown or code files, in which case import from `@basis/ui/markdown`.
- `apiFetch` and the Orval generator now return `Blob` for any non-JSON, non-`text/*` 200 response (generalizing the
  Arrow dataset path to archives, images, and binary file downloads) when `Accept` requests a binary media type.
  `vp run doctor` now accepts nested apps whose parent repo owns `core.hooksPath`. What to do: nothing; re-run
  `vp run client-pull` if your API exposes binary endpoints.
- Parallax's engine does less work and holds less memory at a million rows. A pivot counts its limits as it builds and
  holds 40 bytes a cell where it held 88; the reference pivot of 1,000,000 positions builds in about half the time. A
  reload of a table without a key takes the staged rows as the table, where it copied them a third time, and gives back
  the room it reserved; a flat view sorted anew reorders its rows and keeps its totals and domains; candles, histograms
  and scatters reduce in a fraction of the time; a CSV export reads the table directly, about four times as fast, and an
  export whose layout a view on the screen already shows reads that view. Text without flags travels once, as its
  values, a scroll sends no totals or domains it sent already, and a chart's text is decoded when first read. A
  histogram of a range whose span is not a finite number has no bins. What to do: nothing.
- What the engine counts as held, which decides when it starts its worker again to give memory back, counts what its
  open views hold besides their tables, a pivot's tree among them. A worker whose open pivot holds most of its memory is
  no longer replaced as if that memory were free. What to do: nothing.
- Parallax refuses, where it trapped or misread, what no table or layout can mean. A `Decimal128` column whose
  precision is outside 1 to 38, or whose scale is more than its precision, is refused when it loads. A grouped view
  with more measures than the column limit, 10,000, is refused whether or not it splits by columns. A layout's
  `version` must be a whole number no newer than the engine's: `"future"`, `-1`, `null` or 2^32 + 1 are refused, where
  they read as the current version or as version 1. An exact sum or a chart's volume that reaches the least 128-bit
  value reads as an overflow, a number axis too fine or too wide for doubles draws no ticks, a weighted mean whose
  product passes the double range is infinite rather than NaN, and the median of the largest doubles of each sign is
  their midpoint. What to do: nothing, unless an app sends one of these layouts or tables, which now shows its error.
- A trading session that opens and closes at midnight, `opens: "00:00", closes: "00:00"`, trades all of its own day,
  so a Friday's points sit on Friday, where every instant was placed on the next trading day. A session that opens and
  closes at the same other time, such as 17:00, still opens the evening before. What to do: nothing.
- A first load whose stream fails on its way to the page, after the grid has shown its first rows, tells the views open
  on it: they show the load's error, where they showed its partial rows as if whole. A column's list of distinct values,
  as a filter's checklist reads it, holds at most 100,000 values. A layout link that inflates past 256 KB is refused
  before it is read whole. An Excel export freezes no more columns than a sheet holds, and refuses a group label longer
  than a cell as it does other text. What to do: nothing.
- `useView`'s `handle` is `null` while the layout is invalid or its dataset cannot open, and the view opens afresh with
  the latest layout and windows once the data loads, where it kept the closed handle of its last attempt and its old
  state. What to do: a component that reads `handle` checks it for `null`, as its type already says.
- Grids, charts and the pivot's field list do less work for each frame, move and render, for desktops that draw
  without a GPU. A grid sets a canvas font only where it changes, reads its box only when it resizes, and keeps its
  tooltip's place unless it moves; a chart finds the mark under the pointer by an index, reads its plot's box once a
  hover, writes its tooltip in place, and strokes a run of candles in one path a colour, drawing the same pixels. A
  view checks its layout once a layout; `<Chart rows={...}>` reads its rows again only when they or its columns
  change, and its table's bytes move to the engine's worker rather than being copied. A chart's reversed axis, gain
  colour, donut, labels and drawing tools no longer ask the engine for anything when they change. A status bar's
  clock ticks only while it shows how old its data is. What to do: nothing.
- Charts draw and say what they show more exactly. A bar chart or waterfall leaves room for its labels once, so a
  waterfall's bars are taller than before, and a short bar chart's bars keep their length. A scatter's dot at or
  below zero on a log axis is left out rather than drawn at the axis's foot. A chart's model takes the theme's line
  width and line of small text, and its gutter holds a turned pane's labels. A measurement measures only a series the
  plot draws, its band stays inside the plot after a zoom, and it ends when the pointer is lost, as a drawing being
  made does. The text alternative counts and lists only the series, slices and kinds of step shown, telling a waterfall's
  rise from its fall by its running totals, as it draws them, leaves out a pie's share of
  the whole once a slice is hidden, and says a waterfall's or a pie's refusal. A par axis past a thousand trillion is
  written in scientific notation, a waterfall whose steps reach its total but for rounding is drawn, and a pie whose
  slices sum past the largest double is drawn. What to do: nothing.
- `<Chart rows={...}>` reads a row's getters and its class's properties, as a class's instances have, but not those
  every object has, such as `constructor` or `toString`, which a plain row without them still reads as none. It takes
  a `Date` at a day's midnight in UTC as that day, any other `Date` as its ISO timestamp's text, as before, and an
  object with a `toJSON` method as what that gives, as before. It shows a problem in place of the plot for a bigint, a
  function, an invalid `Date`, an object that holds itself, and a getter or `toJSON` that throws, where it threw. It
  also reads the columns its settings name, `y_right`, `events`, `ohlc`, `volume` and `panes`, which it left out of
  its table. What to do: nothing.
- A grid in a page that imports `@basis/ui/styles.css` but not `@basis/parallax/styles.css` now says it is unstyled,
  as one in a page with no stylesheet did: `@basis/ui`'s classes placed its scroll, so the check passed while the
  grid's own classes were missing. The grid reads `--px-styled`, which parallax's stylesheet sets, so a page whose
  Tailwind scans parallax's sources by `@source` imports the stylesheet too. A theme whose letter spacing is in `rem`
  draws the canvas's text with that spacing, where it was read as `em`. What to do: an app that sees the grid's ERROR line imports `@basis/parallax/styles.css`
  after `@basis/ui/styles.css`, as the README says.
- A pivot whose percentile measure has a title, such as `"p95(spread)"` or `"p99.5(spread)"`, drills down: the drill
  kept those titles, which the engine refused in the flat view, and it now also leaves out the pivot's `chart`,
  `detail` and `totals`. Removing a titled measure in the pivot's settings takes its title, and changing it carries
  the title to its new header, where the engine refused the layout before. A measure's format keeps basis points,
  32nds and par's suffixes when its other parts are cleared. What to do: nothing.
- Runtime fixes. Text typed in a FilterBar's field just before Back, a chip's clear or a saved view moved the address
  is dropped rather than written over the move 300 ms later. `PaginationPrevious` and `PaginationNext` with neither
  `href` nor `render` are buttons whether or not `onClick` is given, so a page that drops `onClick` at the last page
  keeps the focus there. A request outside TanStack Query, as `arrowResponse`'s, stops waiting to retry as soon as its
  signal aborts. `windowsSignIn` reads an empty or garbled JSON answer as one that holds no token, and keeps the token
  in memory where local storage refuses it. `BasisApp` takes its token source back when it unmounts, and
  `setTokenSource` returns the function that puts the one before back. `cusipToIsin` takes a country code in either
  case and refuses a CUSIP holding `*`, `@` or `#` with a reason. A page or page size below 1, or past 2^53, reads as
  1 in `pageSearchSchema`, `usePageSearch` and DataTable. A range filter whose chunk fails to load says so in its own
  field rather than failing the page. `errorsOnFields` and `submitTo` place a 422 on a field within one of the form's,
  as `legs[0].price`, and `submitTo` places the schema's issues on their fields rather than throwing when a value it
  is given fails the schema. `parseAmount` refuses `(+100)`, and `parseThirtySeconds` refuses a price too long for a
  double and reads `-0-00` as 0. `FormEntityField` says under the field when the lookup of the value it holds fails,
  and searches for that value only when it is `minLength` long. What to do: nothing.
- FileImport reads only the sheet it previews, and the sheets before it that cannot be imported, before the preview
  shows. Its Sheet select now lists the visible sheets after that one, reads a sheet when it is chosen, and says why a
  sheet without the schema's columns cannot be imported and drops it. What to do: nothing.
- A test waits longer before it fails: `findBy...` and `waitFor` from `@basis/ui/testing` wait up to 3 seconds, where
  Testing Library's default is one, and a test in the Node DOM has 15 seconds, as one in Chromium has. A page's first
  render on a loaded build agent took over a second and failed a scaffolded test that was right. What to do: nothing;
  a `{ timeout }` an app's test passed to a query only to get past a slow first render may go.
- A pivot whose measure has a title drills down: `drillLayout`, which the pivot's own drill uses, kept every title of
  the pivot in the flat view it gives, and the engine refused a title such as `"sum(par)"` there, since the rows
  behind a value have no such column, so the rows never showed. It now keeps the titles of columns and leaves out
  those of the pivot's measures. What to do: an app that removed `titles` from a drilled layout by hand may stop.
- An app's lint no longer counts a test's statements: `eslint(max-statements)` is off in `*.test.ts` and
  `*.test.tsx`, where a test that sets up, acts and asserts ten things went over its ten, and holds the app's own
  code as before. A browser test may be named `*.browser.test.tsx` with no JSX in it; the docs now name one
  `*.browser.test.ts`, and `.tsx` only when it holds JSX, and the lint still refuses any other `.tsx` file with none.
  What to do: nothing; a test split into helpers only to pass the limit may be one test again.
- `vp run verify`'s lint stage ends the line of a stock rule agents meet most in the preset's own fix, in place of
  Oxlint's help, which said "Consider …" or named a web page: `max-statements`, `max-lines`, `no-await-in-loop`,
  `no-continue`, `id-length`, `prefer-await-to-callbacks`, `no-useless-undefined`, `prefer-top-level-await`,
  `no-await-expression-member`, `no-array-reduce`, `strict-boolean-expressions`, `no-unnecessary-type-assertion`,
  `jsx-filename-extension` and the `typescript(no-unsafe-*)` rules. A `no-unsafe-*` line on a value typed `error`
  says to fix the type error that typed it first. The JSON's `fix` is the same words. What to do: nothing.
- The `AGENTS.md` block `vp run sync` writes opens with the lookups, `vp run docs NAME`, `vp run docs --search WORDS`,
  `vp run docs icons`, `vp run docs api` and `vp run docs api/OPERATION`, each with what it answers. What to do: run
  `vp run sync`, which `vp run upgrade` runs.

- `vp run docs` answers what a test needs to know without the package's built files. A class prints its properties
  with their types, how it is made and its methods: `vp run docs ApiError` gives `status`, `problem` and its shape,
  `Problem` and `ValidationProblem` now listing their fields, and an example of narrowing an unknown error with
  `isApiError`. A component prints, under "In a test", the role and accessible name of each control it renders, as
  DataTable's `checkbox "Select all rows"`, `checkbox "Select {rowLabel}"` and `button "Actions for {rowLabel}"`, and
  FileImport's `button "Import {validRows}"`; the catalogue holds them as a component's `controls`, and a class's as
  `properties`, `construct` and `methods`. `vp run docs` ends with the helpers of `@basis/ui/testing`, `vp run docs
  testing` lists each with what it is for, and `mockApi`, `fixtureBody`, `renderApp` and `workbookFile` print an
  example. What to do: nothing; look a name up with `vp run docs NAME` rather than in `node_modules`.
- `vp run shot` takes `--step 'dblclick:TARGET'`, as a grid's or a pivot's cell drills, and `--step 'upload:FILE'` or
  `'upload:TARGET=FILE'`, which chooses a file of the app, as `tests/trades.csv`, in a file input, by its label even
  when hidden, or in the chooser a button opens. A click, double click or hover may end in `@X,Y`, a point in the
  element, for a cell a canvas draws: `dblclick:css=[role=grid]@180,52`. An upload of a file the app does not hold fails
  before the page opens. A `css=` target of `type` may now hold `=`, as `type:css=input[name=amount]=100`. What to do:
  nothing; drop a Playwright script that uploads a file or double-clicks a cell for the step.
- `vp run fixtures show NAME` prints what a fixture's body holds: its columns and types, its row count and its first
  rows, of an Arrow body or a JSON list, and with `--sum COLUMN --by COLUMN` a column's exact total for each group, or
  with `--distinct COLUMN` a column's values. `@basis/ui` depends on apache-arrow to read it, the version
  `@basis/parallax` already brings. What to do: nothing; never decode a fixture with a script of your own.

- `vp run new form` for a PATCH or a PUT at a path with a parameter, as `PATCH /trades/{trade_id}`, writes a form that
  opens on the record: the page reads it with the GET at the same path, or the one that answers the same schema with
  the same path parameters, shows it through `QueryState`, and starts each field the record holds at its value. A
  required `version`, `etag` or `revision` the record holds has no input: the form's schema leaves it out with
  `.omit` and the form sends it back as it read it. Its test opens on the GET's fixture, `fixtures/NAME-current.json`
  unless one in `fixtures/` answers it, and saves. With no GET that reads the record, it fails with one `ERROR` line
  that ends in the fix. What to do: nothing; an edit form written from a scaffold before this may now be scaffolded.
- A scaffolded table's `getRowId` is a function, `rowKey`, that reads the row's primary key, with a comment that names
  the property and why: the path parameter of the GET that reads one row, as `trade_id` for `GET /trades/{trade_id}`,
  else `id`, else the model's own id, else the one identifier. A page of one record, and an edit form's, is titled,
  and its breadcrumb named, with the record's key, `Trade 12`. What to do: nothing.
- A scaffolded form puts a price in `FormPrice32Field` by `format: price32` as well as `x-basis-format`'s `price32`,
  and, with neither, by a name that says 32nds, as `price_32nds`; a plain `price` stays a decimal amount.
- A scaffolded form no longer copies a field's `description` from the API into its help text, which read as the
  API's words to its clients, as "a fraction: 0.0425 is 4.25%" over a field typed in percent. It stands in a JSX
  comment above the field. What to do: give a field a `description` where the user needs one.
- `drillLayout` takes the layout a page holds, `LayoutFor<Position>`, as `Grid` and `Pivot` do, and gives back a
  `ChangedLayout<Position>`, so `setLayout(drillLayout(layout, ["Atlas"]))` type-checks without `parseLayout`.
- A pivot's settings are named by its `label`, as `Exposure settings`, so two pivots on one page have settings a
  screen reader and a test tell apart; a pivot without a label keeps "Pivot settings". What to do: a test that finds a
  labelled pivot's settings by "Pivot settings" finds them by `${label} settings`.

- `DataTable` takes `serverPages`, for rows the API sends a page at a time: the page, from 1, the page size, the
  API's `total`, `onPageChange`, and optionally `stale` and `onPrefetch`. Its status line counts by the total, `Rows
  51–100 of 1,240`, its Previous page and Next page buttons ask for the pages beside, and it shows every row of `data`
  and sorts, filters and exports nothing of its one page. `pageSearchSchema()` keeps the page in the address as
  `page`, absent on the first page and where it holds one it cannot read, and `usePageSearch({ pageSize })` reads it and moves to another
  page, one history entry each; a FilterBar's change now removes `page`, going back to the first page. `stale:
  query.isPlaceholderData` with `placeholderData: keepPreviousData` keeps the page before on screen, busy, while the
  next loads, and `onPrefetch` hears the page a button would go to as the pointer rests on it or the focus reaches
  it, for `queryClient.query`. The README's "A list the API pages" is the whole page and its test. What to do:
  a page that pages the API by hand, with the page in `useState`, its own Previous and Next and its own count, moves
  to `serverPages` and `pageSearchSchema`; one that fetches the next page in a `useEffect` moves it to `onPrefetch`.
- `PaginationPrevious` and `PaginationNext` take `disabled`, at the first page and the last. A disabled link drops
  its address and the router's link, so it is not a stop for Tab and goes nowhere, and keeps the link role with
  `aria-disabled="true"`; given `onClick` and neither `href` nor `render`, one is a button, which stays a stop for Tab
  while disabled and drops its click. What to do: a pager that left the link out at the ends, or drew it in a
  `<span className="opacity-50">`, gives it `disabled` instead.
- `FilterBar` loads its range of days and range of numbers only when a filter of either kind is in the bar, in one
  chunk of their own, holding the field's label and space while it loads, so nothing moves when it comes. A bar of
  text and choices no longer carries the date-range picker, its calendar grid, the business-day calendars and the
  amount parser. Measured with `vp run budget` on the showcase, whose `/import` was given a bar of a text filter and a
  choice for the purpose: `/import` loads 13.6 kB less JavaScript gzipped, 336.0 kB against 349.6 kB, of the bar's
  41 kB. The split costs the app's other routes 1.7 to 2.8 kB each, as its shared chunks divide further, and
  `/blotter`, whose bar has both ranges, 5.1 kB. What to do: a route whose budget was raised for a bar of text and
  choices may lower it by about 13 kB; a test that reads a range control at once after rendering the bar finds it
  with `findBy…` or `expect.element`, as it comes a moment after the bar.

- `ErrorAlert` takes `action`, `{ label, onClick }`, a way forward of the page's own in place of "Try again", drawn
  as the same button under the API's title and detail, for a refusal that asking again would repeat, such as "Load
  the latest version" after a 409. Its props take `onRetry` or `action`, never both. `isApiError(error, status)`
  tells one status apart, its `status` typed as that status, named from the new `httpStatus`, such as
  `httpStatus.conflict` for 409, so no status is a number with no name. README's "Building a form" has "A stale
  version": the form holds the version it opened on, and a 409 offers the latest, which resets the form to it, as
  the gallery's "A form that sends its version" runs and tests. What to do: replace an alert built by hand from
  `describeError` for a 409 with `ErrorAlert`'s `action`, and a status compared by its number with
  `isApiError(error, httpStatus.NAME)`.
- `eachLimited(items, limit, run)` from `@basis/ui/utils` runs `run` for each item, `limit` at a time, `1` for one
  after another, and resolves with `{ ok: true, item, value }` or `{ ok: false, item, error }` for each, in order,
  never stopping at a failure, for a request per row of an import or per selected trade. README's FileImport example
  books its rows with it and lists the API's refusals. What to do: replace a hand-written sequential helper, a
  recursive `bookFrom(index + 1)` or a worker pool, and a `Promise.all` that sends every row at once, with it.
- `cusipSchema()`, `isinSchema()` and `sedolSchema()` from `@basis/ui/securities` read text as `parseCusip`,
  `parseIsin` and `parseSedol` do and refuse with their reason, such as the check digit it should have. What to do:
  replace a `z.string().refine(isCusip, ...)`, or a transform that adds `parseCusip`'s reason as an issue, with
  `cusipSchema()`.
- `FormEntityField` takes `minLength`, the fewest characters its picker searches for, saying "Type at least 2
  characters to search." until then. What to do: replace a `search` that returns `[]` for short text with
  `minLength`.
- `Num` and `numberText` show a whole number with no decimals unless `decimals` is set: a count reads `58`, not
  `58.00`. A display format keeps its meaning: `Formatted` and a DataTable's numeric column show a whole number with
  the format's decimals, or the formatter's two. What to do: drop `decimals={0}` written for a count; give a `Num`
  whose values may be fractions, as in a table's column, its `decimals`, so its figures line up.
- `sumPrecise` gives `0` for an empty list, and for a list of `-0`s, where `Math.sumPrecise` gives `-0`. What to do:
  nothing; a test that worked round `-0` with `toBeCloseTo(0)` may say `toBe(0)`.
- `eslint(id-length)` no longer checks an object's property keys, which an API names, so a call to the generated
  client such as `searchCounterparties({ query: { q: text } })` passes an app's lint. A one-letter variable or
  parameter, a destructured key renamed to one among them, still fails, as before. What to do: nothing; a search
  written with a longer key to pass the lint may take the API's own name again.
- `checkRoutes` and `expectAccessible` in a Node DOM (`BASIS_TEST_DOM=node`) read an element marked `hidden` as
  hidden, as a browser does. happy-dom lacks the browser's rule for `hidden`, so axe read one as shown: a page with a
  parallax chart or grid failed `aria-tooltip-name` on its tooltip, empty and hidden until the pointer rests on a
  point, in the Node DOM alone. What to do: nothing.

- The grid draws its text in `--text-sm`'s letter spacing, as the DOM's text of that size has it, so its digits are
  as wide as a table's numbers beside it, which they were not by 0.83 px over ten digits once `@basis/ui`'s text
  sizes took letter spacing. Parallax's theme has a token for it, `--px-letter-spacing` (`letterSpacing`), in `em` of
  `--px-font-size` or a length, which `basisTheme` sets to `--text-sm--letter-spacing`. Columns fitted to their values
  are a pixel or so narrower.
- A grid in a page without its stylesheet, as an app's page test that imports no CSS, no longer grows without
  bound: its canvas sat in the box whose height it was sized to, so each resize made both taller. It now keeps no
  height and shows one line where its rows would be, `ERROR The grid is unstyled, …: import the app's
  src/styles.css, …`. A grid whose container gives it no height says so as before. What to do: import the app's
  `src/styles.css` in a page test that renders a grid, as the example's `test-support.tsx` does.
- Enter on a pivot's value opens the rows behind it, as a double click does, so the drill-down needs no pointer: a
  grid's Enter on a data cell does what its double click does, activating the row and, in a pivot, calling
  `onDrill`. Space still checks rows and opens groups, and Enter on a link cell still clicks it.
- `FrameColumn.value(row)` says what it returns, in the catalogue and in the parallax README's new "Read a frame's
  cells": a `CellValue`, an object whose `kind` says what it holds, such as `{ kind: "number", value: 250.75 }` or
  `{ kind: "text", value: "Atlas" }`, never a bare number or string, with how to read a number and a text out of a
  frame, and `pathValue` from `@basis/parallax/internals`, which makes a value a plain number or string. Nothing else
  changed.
- A measure names the column it reads, in its type and when a layout is checked. `{ aggregate: "count" }`
  type-checked and then failed as the view opened, the engine refusing a column named `(none)`: it is now a type
  error, as is any aggregate but `count_all` without a column, and a layout from storage or a link that has one is
  refused by `checkLayout` before the engine sees it. `count` counts the values a column holds; `count_all` counts
  the rows and names none. Every layout `checkLayout` refuses is now one line,
  `ERROR The layout is not valid at measures[0]: count needs a column, …`, each problem at its place and the last
  ending in what to write, and a grid, a pivot and a chart show that line, and `onError` hears it, where they showed
  `Invalid layout:` and Zod's lines. `LayoutMeasureInput` is a measure as written. What to do: give each measure its
  column, or count rows with `count_all`; a test that matched `Invalid layout:` matches
  `ERROR The layout is not valid`.
- The README's `EntityPicker` and `SecurityPicker` examples, and the pickers' own, pass an app's lint: they read the
  search's answer as `const found = await ...; return found.data;`, since `(await ...).data` breaks
  `unicorn(no-await-expression-member)`, and the issuer search takes `name`, since a one-letter key such as `q` breaks
  `id-length`. The README's settlement form names its ISIN's length rather than writing 12. What to do: write a search
  as the examples do.
- `vp run new` writes what agents in trials rewrote. A table's test finds the first row by a cell no other row shows,
  where it failed with "Found multiple elements" on a fixture of several rows of one desk. A label keeps a schema's
  `title` as written, `CUSIP` where it wrote `Cusip`, and one made from a name writes identifiers and codes in
  capitals, `Security ID`. A route the sidebar lists takes a plain icon of its kind, `TableIcon`, `InfoIcon` or
  `SquarePenIcon`. `--path '/bonds/$cusip'` gives the route another path than `/NAME`. A page or a form opens at a
  committed fixture of the operation's success and writes no placeholder fixture beside it, and a form's fixture of
  success is written beside a refusal that was the only fixture of the request, the refusal given its body as
  `request.body_match` so fixture mode reaches both. A page lays its fields out in `DescriptionList` and shows a date
  through `DateTime`. A rate, by a `pct` or `bps` display format or a name `rate`, `yield` or `coupon`, takes
  `rateSuffixes`. A form's test sends on the success's handler, and a second test answers with the 422 on
  `get<Operation>MockHandler422` and finds it on the page, where it answered the 422's problem under the 201 handler
  and asserted the success. What to do: nothing; a scaffold written before keeps its text until it is written again
  with `--force`.
- The first `vp test` after a page first imports a package, as a form imports `@tanstack/react-form`, or a module of
  `@basis/ui` no page imported before, as `@basis/ui/dates`, passes. It failed once and passed on the next run: Vite
  reuses what it pre-bundled while the lockfile and its configuration's hash are unchanged, without reading the app's
  modules again, so it found the new import only when a test loaded the page, bundled every dependency again and
  reloaded the tests' page mid-run, and the page's hooks ran on a second copy of React, failing with
  `Cannot read properties of null (reading 'useId')`. `basisPlugins()` now names every package module the app's
  modules import in `optimizeDeps.include` in `vp test`, so a new one changes the hash and is bundled before the tests
  start. What to do: nothing; an app's `optimizeDeps.exclude` still keeps a package out.
- `vp run new form` binds step 9.7's form fields: a time of day (`format: time`) in `FormTimeField`, with its
  seconds, a list of an enum's values in `FormMultiSelectField`, a Treasury price in 32nds (`x-basis-format`'s
  `price32`) in `FormPrice32Field` read by `price32Schema`, and text of several lines, a `maxLength` over 200 or a name
  ending in notes, comment or remarks, in `FormTextareaField`; its test fills each, and a table or a page shows a list
  of choices as text. It wrote them as text or left them out. A form's test finds each field within the form, since a
  page named after one of its fields, as `vp run new form settle` for a body with a `settle` date, failed its own test
  with "Found multiple elements": the form's name was that field's label too. What to do: nothing; run
  `vp run new form NAME --operation ID --force` to write a form again with its new fields.
- `checkRoutes` opens a form's route at its own fixture. A route with a parameter opened only at a sample from a
  fixture of a `GET`, so the form `vp run new form` writes at `/book-trade/$deskId`, whose page makes no `GET`, failed
  its route's test with "takes a parameter no fixture in fixtures/ gives". Failing a `GET`, a fixture of another
  method answered with a 2xx whose operation takes the route's parameters gives the sample, as the form's own
  `POST /desks/{desk_id}/trades` fixture does.
- `vp run docs` looks up what agents asked of it and did not find. `vp run docs icons` lists every icon by group, an
  older name in brackets after the one it stands for; `vp run docs ArrowUpDownIcon` says that an icon exists and how
  to import it, by its name or an older one, and a name `@basis/ui` lacks fails with the nearest ones; and
  `vp run docs --search arrow` names the icons a word finds. `vp run docs api` lists the operations of the app's
  `openapi.json`, and `vp run docs api/ID`, or the id alone, prints one: its parameters, its request body's and each
  response's schema one level down, and the generated client's hook, types and mock handlers for it. The view of one
  entry prints each prop's and field's type and description whole, where it cut them at about 60 characters. A
  search also reads the props' names and descriptions, each README section's text and each `###` subsection, which
  `vp run docs "Writing a fixture"` prints by its heading, and ranks a prop's name above a mention in text, so
  `--search signed` finds `Num`'s `signed`; one that finds nothing names the entries that hold some of its words.
  The catalogue gains `iconGroups`, each icon's group, lucide's name for it and its older names, and its `icons` no
  longer lists `IconProps`, a type. What to do: look icons, props and operations up with `vp run docs` rather than in
  `node_modules` or by reading `openapi.json` with a script.
- Every task's command, which Vite+ prints before the task's output, names its script by its path through the app's
  `node_modules/@basis/ui`, 45 characters, where it named its absolute path in pnpm's store, over 200. Vite+
  still prints `⊘ cache disabled` after it, which no setting turns off. `vp run verify` prints the line that it did
  not record the commit for `vp run review` only when files git does not track are all that stop it, and says to
  commit them or exclude them; while tracked files have changes, as during work, it prints nothing of it.

- `vp run budget` weighs each route as a signed-in user opens it. It answered no sign-in, so in an app whose
  production build signs in, as the template's does, the app showed its error page and every route weighed the shell
  alone: 243.5 kB for each of the template's routes, whose pages load up to 255. It now answers the token request
  `src/sign-in.ts` makes to another origin with a stand-in user's token, answers `/api` from `fixtures/` as fixture
  mode does, and fails a route whose page never showed with an `ERROR` line quoting what it showed. It weighs every
  route of the router: one the budget does not name is held to the largest budget the app gives, and over it the line
  names what to add, so a new page needs no step. A route over its budget names its three largest scripts and what grew
  since it last passed, kept in `node_modules/.cache/basis-ui/budget.json`.
  What to do: budgets were set from wrong weights in every app that signs in, so `vp run budget` will fail after the
  upgrade on routes that did not grow. Run it, and set each route's budget a little over the weight it prints, where
  the page needs all it loads; a route it names with no budget passes under the largest, or takes the line it gives.

- `vp run verify` formats the app's files before it checks them, as `vp check --fix` does, and names them in one line,
  `Formatted 2 files: src/pages/bond.tsx and src/routes.ts.`, to stderr under `--json`. In CI, where `CI` or
  `TF_BUILD` is set, and with `--no-format`, it writes nothing and fails a file not formatted, as before. The hooks
  run it with `--no-format`.
  What to do: run `vp run sync`, which writes the hooks; run `vp run verify` alone after a change, with no
  `vp check --fix` before it.

- `vp dev` records its process and port in `node_modules/.cache/basis-ui/dev-server.json`, and `vp run dev-stop` stops
  exactly that process, or fails with an `ERROR` line when none is running. `vp run shot` starts and stops its own
  `vp dev`, as the skills and `AGENTS.md` now say: start one only to drive the app with Playwright, and stop it with
  `vp run dev-stop`, never by a name pattern.
  What to do: run `vp run sync` for the skills and `AGENTS.md`.

- `vp run shot` no longer fails on the API's 4xx answers to a query or a mutation that the page shows, such as a 422
  on a form's fields: `[telemetry] error ApiError` and Chromium's line for the response are listed in the console file
  as `shown, not counted`. Every other console error still fails it, and its `ERROR` line quotes the first.

- A form the API refused is sent again on the next submit, whichever field changed, or none. `submitTo` put a 422's
  errors where TanStack Form keeps a submit's errors, which only a change to that field cleared, and TanStack Form
  sends nothing while a field holds one, so changing another field, such as the desk where the API refused the face
  amount, left the form unsendable. Now the next submit clears the errors of the last answer before the form checks
  its fields, and the answer to it places its own; a change to a field still clears that field's error, and the
  schema's errors still stop a submit. `submitErrors` does the same when given the `formApi` its `onSubmitAsync` was
  called with, as `submitErrors(error, { fields, message, form: formApi })`.
  What to do: where a page cleared `errorMap.onSubmit` with `setFieldMeta` before `handleSubmit` to get past this,
  drop that code and call `form.handleSubmit()` alone.

- A grid's, a pivot's or a chart's layout kept in a typed state goes back to it: `onLayoutChange` takes a
  `ChangedLayout<TRow>`, a whole `Layout` that names only the columns of the dataset's rows, where it took a
  `Layout`, so `const [layout, setLayout] = useState<LayoutFor<Position>>(...)` with `onLayoutChange={setLayout}`
  compiles on `Grid`, `Pivot` and `Chart`, as a state of `LayoutInput` or `Layout` still does. `ChartOptions` takes
  the rows' type, `ChartOptions<TRow>`, and `ChangedLayout` is exported.
  What to do: where a page kept a typed dataset's layout out of state, or cast it, because the setter did not
  compile, keep it in `useState<LayoutFor<Row>>` and pass the setter.

- A test answers a dataset route from a committed fixture in one line: `fixtureBody(name)`, from
  `@basis/ui/testing`, reads the fixture in `fixtures/` by its file's name as fixture mode reads it, its `body_base64`
  bytes, or its `body_file` in Chromium, and gives them as a Blob for the generated client's handler, as
  `await mockApi(getPositionsMockHandler(await fixtureBody("positions.json")))`. A name no fixture has, a body file
  in a Node DOM and a test run without basisTest()'s setup each fail with an `ERROR` line that says what to do.
  What to do: where a test read a fixture with `import.meta.glob` or a JSON import and decoded its base64 itself,
  hand the generated handler `await fixtureBody(...)` instead.

- A DataTable numeric column takes `signed`, as `Num` and `Formatted` do: it writes a gain's plus sign, colours a
  gain and a loss with the `gain` and `loss` tokens, and leaves zero, once rounded, in neither, and the filter matches
  the sign. `numberText(value, { signed: true })` writes the same text, `+0.25`, and its options' type is
  `NumberTextFormat`. parallax's grid has no signed format: its cells are the engine's text, which this release
  does not change.
  What to do: where a column drew `cell: (row) => <Formatted value={row.change} format={...} signed />`, or wrote
  its sign itself, write `signed: true` on the column and drop the `cell` and its `text`.

- `TextLink` gives a link in text, such as a CUSIP in a table's cell, the theme's look for one: the primary colour,
  underlined, with the focus outline every control has. It takes the router's `Link` through `render`, as
  `<TextLink render={<Link to="/bonds/$security" params={{ security }} />}>`, as `ButtonLink` does. `basis/theme-classes`
  now reads the router's `Link`, which renders a plain `<a>`, and refuses a text or background colour and a text
  decoration on it, such as `text-primary underline`, with an `ERROR` line that names `TextLink` and `ButtonLink`; a
  class that only places it still passes.
  What to do: `vp check` may fail on a `Link` from `@tanstack/react-router` given colour or decoration classes. Write
  it as `<TextLink render={<Link to="..." />}>`, or as a `ButtonLink` where it looks like a button, with the classes
  that place it, if any, on `TextLink`.

- The lint refuses React's APIs that React 19 and the React Compiler made obsolete, in app code, each with an `ERROR`
  line naming the form to write: `forwardRef`, since `ref` is a prop of a function component; `memo`, `useMemo` and
  `useCallback`, since the compiler memoises; `useContext`, for `use(Ctx)`; `<Ctx.Provider>`, for
  `<Ctx value={...}>`; and React imported whole, as `import React from "react"` or `import * as React from "react"`,
  for the names used. `basis/no-obsolete-react` refuses them imported, re-exported or read off React, as
  `React.memo`, and `basis/no-context-provider` refuses `<Ctx.Provider>`. `react/hook-use-state` is off in app code,
  since a value made once for a component's life is `const [value] = useState(() => init())`, with no setter.
  What to do: `vp check` and `vp run verify` may fail after the upgrade on code that passed before. Fix each `ERROR`
  line as it says: drop `memo`, `useMemo` and `useCallback` and write the component, value or function as it is, or,
  for a value made once, such as an object whose identity an effect or a subscription depends on, write
  `const [value] = useState(() => init())`; take `ref` as a prop; read a context with `use(Ctx)` and render it as
  `<Ctx value={...}>`; and import the names used from `react`.

- `Price32Input` takes a Treasury price as a trader types it, in 32nds, `99-16`, `99-16+` or `99-162`, as a decimal,
  `99.5`, or as a handle, `99`; it echoes the decimal, shows the price in 32nds once left, and holds what
  `AmountInput` holds: the price, `null`, or the text while it reads as none. `price32Schema()` checks it in a form,
  and `parsePrice32` in `@basis/ui/numbers` reads the same text, refusing `99-32`, `99-1`, `99-16++`, a negative
  price and a decimal between two eighths of a 32nd, which it names the nearest of.

- `TimeInput` takes a time of day, such as a cut-off, as a `Temporal.PlainTime`: `9:30`, `0930`, `930`, `9.30` and
  `9:30 pm`, shown in 24 hours once left, stepped by Up and Down to whole multiples of `step` minutes within `min` and
  `max`, with `seconds` for `09:30:15`. A time it cannot take leaves it `null` with the reason, as a date field does.

- Form fields for the controls that had none: `FormTextareaField`, `FormRadioField`, `FormSwitchField`,
  `FormEntityField`, `FormMultiSelectField`, `FormDateRangeField`, `FormMonthField`, `FormPrice32Field` and
  `FormTimeField`, each typed by what its control writes, as the others are, and each showing a 422's errors that
  `submitTo` places. `FormEntityField` holds the chosen item's `itemValue` and finds the item for a value it opens on
  with `find`, or with `search`; `FormDateRangeField` holds `{ start, end }` as ISO 8601 text, `DateRangeText`.
  What to do: where a page builds one of these by hand from `Field`, `FieldLabel`, the control and `FieldError`,
  use its form field.

- `MultiSelect` opens under the page's control, `open` and `onOpenChange`, as `Select` does, and takes
  `aria-invalid`, `aria-describedby` and `onBlur` for its trigger, as a form field gives them.

- `MonthPicker` and `TreeSelect` can be emptied: with `clearable`, their popover offers Clear, which hands
  `onValueChange` `null`. Without it, `onValueChange` is still only handed a month or a node, so its type does not
  change; `value` takes `null` for none, as it did. `TreeSelect` now calls `onValueChange` only when the node changes,
  not when the node already chosen is chosen again, as `MonthPicker` and `Select` do.
  What to do: an app type that extends `MonthPickerProps` or `TreeSelectProps` in an `interface` writes it as a type
  intersection, `type MyProps = MonthPickerProps & { ... }`, since each is now a union of its clearable and its
  plain form.

- `DataTable`'s column ids are typed. Columns written in place give the table their ids as a union, and a sort or a
  hidden column, its default and its change, names only those: `defaultSorting={[{ id: "prce" }]}` no longer
  compiles, and `onSortingChange` and `onHiddenColumnsChange` hand back those ids. `DataTableColumn`, `DataTableSort`
  and `DataTableProps` take the id's type as a last, optional parameter; columns held as `DataTableColumn<Row>[]`, or
  built from data, keep `string` ids and take any.
  What to do: where a page holds a table's sort or hidden columns in state typed `DataTableSort[]` or `string[]` and
  writes its columns in place, type the state by the ids, as `useState<readonly DataTableSort<"par" | "cusip">[]>`,
  or give the columns the type `DataTableColumn<Row>[]`. Fix any id the compiler now refuses: it names no column.

- `DataTable` says what changed. Under its rows, a status line says which rows show, on every table now, not only a
  paged one: `Rows 26–50 of 120` paged, and `120 rows`, or `8 of 120 rows` while a filter hides some, unpaged. A screen
  reader reads it out as a filter, a sort or a page changes the rows, with the sort in words only it reads. The page
  buttons stay focusable at the end they would pass, marked `aria-disabled` rather than `disabled`, so the focus stays
  on "Next page" at the last page. The rows scroll with a padding of the sticky heading row's height for the table's
  density, so a row the focus moves to is never under it.
  What to do: re-record any screenshot baselines of a page with a DataTable, which now has a footer line. A test that
  asks for the page buttons to be disabled asks for `aria-disabled="true"`, and a test that finds an unnamed `status`
  on a page with a DataTable names the one it means.

- `DataTable` takes `selectionActions`, a function of the selected rows the filters keep, on every page, and their ids,
  that returns the actions on all of them at once, as `rowActions` returns a row's, such as "Approve 3" and "Cancel
  3", shown as buttons in the toolbar beside the count while any row is selected. They go once the selection is
  empty, with the focus left on the count. It works with the table's own selection and the app's.

- `FilterBar` keeps the focus when a clear removes the button pressed: on the next chip's button, else the one before,
  else the cleared filter's control; "Clear all" leaves it on the first cleared filter's control. It takes
  `resultCount`, the rows the filters keep, shown as a status line, `12 results`, that a screen reader reads out as it
  changes.

- `FileImport` keeps one element round its stages and moves the focus with them: the preview's summary, now a status
  line, takes it as the preview opens, and "Choose a file" on the way back, after "Choose another file" or an import.
  "Import N rows" keeps the focus while it waits, marked `aria-disabled`. The workbook reader loads as a chunk of its
  own only when a workbook is chosen, so a page that imports only CSV never fetches it.
  What to do: a test that asks for the waiting import button to be disabled asks for `aria-disabled="true"`.

- `EntityPicker`'s status line says how many results a search found, `3 results`, as well as "Searching…" and "No
  matches", so a screen reader hears that results arrived. `SecurityPicker` says it too.

- `Board` is typed by its ids, is one tab stop, says its moves and draws only the cards that change. Its column and
  lane ids are type parameters inferred from `columns` and `lanes`: `BoardItem<TColumn, TLane>`,
  `BoardColumn<TColumn>`, `BoardLane<TLane>` and `BoardMove<TColumn, TLane>` take them, each `string` unless given,
  so an item in a column the board does not have no longer compiles, `onMove` and `canMove` get the app's own union,
  and on a board without lanes a move's `lane` is `undefined`. `canMove` may return a sentence, which refuses the
  move and is said as the reason. Ctrl with Left or Right moves the focused card to the next column, and with Up or
  Down to the next lane. The "Move to" menu is one for the board, made when it opens beside the card, rather than a
  Base UI menu on every card; each card's button opens it, in the tab order only on the card that holds the focus,
  and the context-menu key or Shift+F10 opens it from the card. After a move by a key or the menu the focus is on the
  card in its new cell once it is drawn, and a polite status line, an `<output>` in the board, says "Moved NAME to
  COLUMN" (with "in LANE"), or that a move was refused and why. A card is drawn again only when its item, focus,
  selection or drag changes: an arrow key on a board of 300 cards drew all 300 and now draws 2. A card dropped on
  its own column of a board without lanes is no longer handed to `onMove`.
  What to do: where the board's columns are written in place or typed `BoardColumn<State>`, type each item's
  `column` (and `lane`) as that union, as `interface Ticket extends BoardItem<State, Person>`, or type the columns
  `readonly BoardColumn[]` to keep plain strings. Keep `renderCard` and `cardLabel` stable and give a changed item a
  new object, since a card whose item, function and state are the same is not drawn again. In tests, focus a card
  before Tabbing to its menu button, or press Shift+F10 on it; Ctrl with an arrow no longer moves the focus on a board
  with `onMove`; and a page with a board has one more `status` role.

- `checkTheme` refuses a theme whose row is not a multiple of 4 pixels in either density: the `md` control's height,
  which parallax's grid takes for its rows, and each of `tableRows`. A row of 26 pixels is 32.5 device pixels at
  Windows' 125 % scaling, where the grid repaints every row on each scrolled frame rather than copying its canvas.
  The `desk` theme's compact `md` and `sm` controls are 24 pixels, where they were 26 and 25, so its compact grid's
  rows are 24. `ThemeInputs`' `fonts` takes two letter spacings, `headingTracking` and `capsTracking`.
  What to do: in a theme file of your own, such as one the gallery's theme studio exported, set each row the `ERROR`
  line names to the multiple of 4 it gives, and add `headingTracking: "-0.025em"` and `capsTracking: "0.1em"` to its
  `fonts`, the shipped themes' values.

- Letter spacing is the theme's: Tailwind's `tracking-*` utilities are removed, so `tracking-tight` and its kind are
  unknown classes, and `basis/theme-classes` refuses a `tracking-*` class on a plain element with an `ERROR` line.
  Headings take the theme's `tracking-heading`, and an eyebrow and a menu's shortcut `tracking-caps`, -0.025em and
  0.1em in every shipped theme, as before.
  What to do: drop each `tracking-*` class the lint names; for a heading or a label in capitals, use `TypographyH1` to
  `TypographyH4` or `TypographyEyebrow`, whose spacing is the theme's.

- The titles of `Card`, `Dialog`, `AlertDialog`, `Sheet`, `Drawer`, `Popover` and `Empty`, and the figures of
  `StatCard` and `MetricStrip`, take the theme's heading weight, `--font-weight-heading`, and the titles its heading
  face, as `TypographyH1` to `TypographyH4` and `SectionHeader` do. In every shipped theme that is Inter at 600, so a
  dialog's, a sheet's, a drawer's, a popover's and an empty state's title are a step bolder than their 500 before.

- An app's CSS is generated from `@basis/ui`'s built components and shell alone, where Tailwind scanned the whole
  build, the preset, the testing helpers and the declarations included, for classes: `packages/consumer`'s stylesheet
  is 160.2 kB, 27.0 kB gzipped, where it was 161.4 kB, 27.2 kB gzipped, with no class a component uses lost.

- A page loads one Latin Inter: the face with tabular figures, which parallax's canvases draw in, is the text's own
  Latin file with the optical size axis, where it was a second file without it, 48 kB that an app's build no longer
  emits. Its digits are the same at a canvas's sizes.

- Every `vp run` task reads its arguments one way: a flag's value after the flag or after `=`, as `--stage=lint`,
  which `vp run fixtures new --status` and `vp run docs --search` did not take; `--help`, which prints how to run the
  task; and a flag the task does not take, which fails with one line, `ERROR vp run TASK takes no --FLAG:` and how to
  run it. `vp run docs NAME --full` and `vp run sync --write` now fail with that line, where each had its own.

- A `WARNING` line from `@basis/ui/testing`, as `checkRoutes`' list of fixtures no page asked for, goes to the
  terminal's stderr through a setup file `basisTest()` adds, and through a browser command in Chromium, so an agent
  sees it on a passing run: Vitest's `minimal` reporter, which it picks for an agent, hid it with the passing test's
  console. `vp run verify` passes the lines on to its own stderr.

- `vp run docs` and `catalogue.json` give each prop whose type fills in one of Base UI's default type arguments its
  real type, as `React.ReactElement | ComponentRenderFn<HTMLProps, ButtonState> | undefined` for `render`, where 231
  props of 196 components, `render` on most Base UI parts and a few `value`, `handle` and `className` props, showed a
  garbled one, as `ComponentRenderFn<, ButtonState>`.

- A route's test from `checkRoutes` fails on a request that only orval's generated handlers answered, since their
  made-up data proves nothing about the page, with an `ERROR` line that names the `vp run fixtures new OPERATION` to
  run. `vp dev`'s fixture mode still answers from them.
  What to do: run `vp run fixtures new OPERATION` for each request the `ERROR` lines name, and make its request and
  body look like the API's.

- A route with a parameter and no sample fails its test with an `ERROR` line, where it was skipped. `checkRoutes`
  takes `skip`, each route whose page cannot be opened in a test with the reason, which the skipped test's name shows.
  What to do: add a fixture of a `GET` the route's page makes, or name a sample in `checkRoutes`' `params`; only a
  page that cannot be opened in a test goes in `skip: { "/route/$param": "why" }`.

- `mockApi` answers a request to `/api` that no handler takes with a `501`, and fails the test that made it with an
  `ERROR` line naming it, where the request went on to a server that was not there. Its `requests` lists each request
  the app made to `/api` since the last `reset`, method, path, query and parsed body, so a test asserts what a button
  sent without a handler of its own to record it.
  What to do: answer each request a test's page makes, with `mockApi(handler)` or `api.use(handler)`.

- A fixture can name a part of the request's JSON body as `request.body_match`: it answers only a request whose body
  holds each of its keys with an equal value, and wins over a fixture of the same request without one. So one
  `POST` can answer a success and another body a 422. `vp run fixtures check` checks that it names fields the
  operation's body declares, with values its schema accepts.

- Once every route's test has run, each `GET` fixture no page asked for as it opened is a `WARNING` line in the
  tests' output, which fails nothing.

- `vp run verify` logs each run, and each failure, to `basis-verify-log.jsonl` in the clone's git folder, and
  `vp run verify --log` sums the log up: each stage and rule with the number of runs it failed in, and the runs and
  those that passed, or with `--json` one line of JSON. `vp run review` adds how many runs failed on the way to the
  commit it summarises.

- A form field takes only a TanStack Form field that can hold what its control writes, so a wrong pairing no longer
  compiles. `FormTextField`, `FormDateField` and `FormSecurityField` write any text, so a field of an enum, such as
  `"Buy" | "Sell"`, is refused; `FormAmountField` writes what `AmountInput` holds, unparsed text and `null` among it,
  so a `z.number()` field is refused; `FormSelectField`'s options must be values the field holds, so options of any
  text on an enum's field are refused; and `FormCheckboxField` writes `false`, so a `z.literal(true)` field is
  refused. The `optional` and `nullable` rules hold as before. `FormTextFieldProps`, `FormAmountFieldProps` and
  `FormDateFieldProps` take no type argument, `FormSelectFieldProps` takes its options' value type, and
  `FormSecurityFieldProps` its item and the kinds it reads. `FieldBinding`, the props every binding shares, and
  `FormSelectOption` are exported, and `FormFieldApi` takes a second type, what its `handleChange` must take.
  What to do: give an enum's field `FormSelectField`, with `options` written `as const` or from the schema's
  `options`; give an amount's field `amountSchema()` in the form's schema, whose output is the number; make a box that
  must be ticked `z.boolean().refine(Boolean)`; and drop any type argument written on `FormTextField`,
  `FormDateField` or `FormAmountField`.

- `submitTo(schema, send)` is a form's whole `onSubmitAsync`: it parses the form's value once with its Zod object
  schema, hands `send` the parsed value, puts a 422's errors on the fields of the schema's shape they name, and makes
  any other failure, a 422 naming a field the form lacks among them, the form's own error, "It was not sent." unless
  `message` says otherwise. `errorsOnFields` and `submitErrors` take the form's schema in place of a list of its
  fields' names, which they still take. `vp run new form` writes `submitTo`.
  What to do: replace a form's hand-written `onSubmitAsync`, its `failureOf` helper and its `fieldNames` list with
  `onSubmitAsync: submitTo(schema, async (data) => mutation.mutateAsync({ data }), { message })`, and pass the schema
  to `errorsOnFields` above the button.

- `isCusip`, `isIsin` and `isSedol` are type guards, so `z.string().refine(isCusip)` parses to a `Cusip`.
  `SecurityPicker` and `FormSecurityField` take the kinds they read as a type, so `kinds={["cusip"]}` hands `search`
  a `SecurityIdentifierOf<"cusip">`, whose `value` is a `Cusip`, and a search that takes only a CUSIP does not compile
  on a picker that reads all three. `parseSecurityIdentifier(text, kinds)` types its identifier by `kinds`, and
  `SecuritySearch` takes the kinds as its second type.

- `filterRows`' `fields` are typed by each filter's kind, `FilterCellOf`: a number range's field gives a number, a
  date range's a `Temporal.PlainDate` or ISO 8601 text, and the rest text or a list of texts, each or `null` or
  `undefined`. A field that gave another kind's value, such as a number range's `String(row.par)`, matched nothing.
  What to do: where `vp check` now fails on a field, give the value its kind compares, such as `row.par` itself.

- `RadioGroup`, `ToggleGroup`, `Tabs`, `Slider` and the radio groups of `DropdownMenu`, `ContextMenu` and `Menubar`
  take one value type, as `Select` does, so `value`, `defaultValue`, `onValueChange` and an item typed with it
  agree, where Base UI's props took any value. A radio group's, a tab's and a toggle's values are text, a slider
  given a number hands back a number and given a list a list, and `Tabs` hands `onValueChange` `null` when no tab it
  could open is left. Their props types, such as `RadioGroupProps<TValue>`, take the value type.
  What to do: drop the `unknown` annotations and `typeof` checks in their handlers, which `vp check` may now call
  unnecessary; give a handler of `Tabs` a `null` case; and write a radio's, a tab's or a menu option's number value
  as text.

- The options of `@basis/ui/dates`, `/numbers` and `/utils`, and `createFormatter`'s format, take `undefined` for an
  option left to its default, as the components' props do, so an optional prop passes straight through under
  `exactOptionalPropertyTypes`, as in `settlementDate(tradeDate, { calendar, days })`.

- `AppShell` is followed by the keyboard and a screen reader. Tab's first stop is "Skip to content", hidden until it
  has the focus, which moves the focus to the main region. When the pathname changes, the focus moves to the new
  page's level-1 heading, a `Page`'s title, which takes the focus from script with `tabIndex={-1}`, or to the main
  region on a page with none, and the page's title is spoken once in a polite live region, an `<output>` in the main
  region. A page that suspends takes the focus on its heading when it renders. The first page, a change of search
  parameters or hash alone, and an open dialog keep the focus where it is.
  What to do: give a route that shows no `Page` a level-1 heading of its own. A test that expects the focus on the
  sidebar's link after following it finds it on the new page's heading.

- A sidebar slid off the canvas, `collapsible="offcanvas"` folded, is `inert`: out of the tab order and the
  accessibility tree, as it is out of sight. Its rail goes with it; the trigger and Ctrl+B bring the sidebar back.
  Folded to its icons, it stays in both.
  What to do: a test that finds a folded sidebar's links by their role finds none.

- A shortcut declared with `useShortcut` by a component inside a `DialogContent`, `AlertDialogContent`,
  `SheetContent` or `DrawerContent` runs while that dialog is the one in front; before, every shortcut waited while
  any dialog was open. The page's shortcuts, and a dialog's behind another, still wait, and a dialog's shortcut and the
  page's may take the same keys with no conflict. A key without a modifier waits in the dialog's fields, as on the
  page. The `?` list shows what runs on the page, without a dialog's.
  What to do: a dialog that listens for its own keys, such as `mod+s` to save, may declare them with `useShortcut`.

- `MasterDetailList` is one stop for Tab: its current item, or its first while none is current. The arrows, Home and
  End move between the items as before.
  What to do: a test that tabs from one item to the next moves with the arrow keys.

- `Tree`'s rows carry `aria-posinset` and `aria-setsize`, their place among their parent's children, so a screen
  reader says "2 of 5".

- The date pickers' month and year steps and `MonthPicker`'s year steps stay focusable when they disable themselves at
  a limit, through Base UI's `focusableWhenDisabled`, so the focus that pressed one stays in the popover. They are
  `aria-disabled` rather than `disabled`, and a Button disabled that way looks disabled.
  What to do: a test that expects such a step `toBeDisabled()` expects `aria-disabled="true"`.

- `@basis/parallax`'s canvases no longer read their tokens again when the `style` of `<html>` or `<body>` changes, as
  Base UI's scroll lock writes it each time a dialog or a menu opens and closes, or when a script or a meta tag is added
  to the head. The class, `data-theme`, `data-density` and `data-motion` there, a stylesheet added or taken away, and
  `themeChangeEvent` still count.
  What to do: an app that changes a token by setting a variable in the style of `<html>` or `<body>` dispatches
  `themeChangeEvent` on the document after it, as it already must for a wrapper's style.

- `@basis/parallax`'s charts space their labels' lines by the theme's `text-xs` line height in every theme. A theme
  that gives that line height as a length, as `desk` does, left the canvas at its 16-pixel fallback whatever the theme
  said; `desk`'s own is 16 pixels, so it draws as before. `--px-line-height-small` and a theme's `lineHeightSmall` now
  take a number of times the small text's size, as CSS's `line-height` does, as well as a length.

- `@basis/parallax`'s grid searches once typing pauses for 150 ms, or at once on Enter, on clearing the search box or
  on leaving it, rather than on every key, so the engine runs one search for a word and `onLayoutChange` gets one
  layout.
  What to do: a test of an app that types into the grid's search and reads the layout or the rows straight after
  polls for them, as `expect.poll` and `expect.element` do.

- The default theme's look is refreshed. Its grey is calmer, a faint cool tint rather than a slate, and its light page
  sits a clear step below the white cards on it. The brand is an ink blue, less saturated than before. The sidebar
  recedes: the page's grey in light mode, below the cards in dark. Both shadows are layered, tinted with the neutral in
  light mode and lit along their top edge in dark. The radii are whole pixels, 4, 5, 6 and 8, and a menu's corner is
  its items' plus its padding, so the two stay concentric. Every step of the type scale takes Inter's own tracking,
  and Inter is bundled with its optical size axis, so a heading at 24 pixels and up takes Inter's display cut. Four of
  the default's light chart colours moved by a shade to keep 3:1 on the darker page. The other themes keep their
  colours and take the tracking.
  What to do: re-record any screenshot baselines an app keeps. A theme of an app's own, made with `vp run
  @basis/ui#theme new NAME`, adds `letterSpacing` to each step of its `type`, as CSS such as `"-0.011em"`.

- Six components for a dense page of records, in a new Workbench family. `SectionHeader` heads a group of cards or
  panels within a page, with an optional `count`, `description` and `actions`. `MetricStrip` shows a row of figures,
  each a label over its value in tabular figures with an optional change written as StatCard's, split by rules, at
  `size` `default` or `sm`. `MasterDetail` lays a `list` beside the selected record's `detail` on a Resizable handle,
  each pane a named region, with `empty` shown while nothing is selected; `useMasterDetailSelection` keeps the
  selection in the address's `selected` parameter, so it is a link and Back steps through it, and the route's
  `validateSearch` takes `masterDetailSearchSchema("selected")`; `MasterDetailList` and `MasterDetailItem` are a plain
  list to select from, its items buttons marked `aria-current`, moved between with the arrow keys, Home and End.
  `StatusDot` shows a status as a dot in its colour, with its label as children or an `aria-label`, which the type
  requires. `CopyButton` copies its `value`, named by its `label`, its icon a check in the success colour for a
  second after, with no motion, and says "Copied" to a screen reader. `Timeline` lists a record's events in order,
  each with its time, actor, event, detail and status dot.

- A firmer, quieter look for the components an app already uses. `Card` is raised by an edge and the theme's raised
  shadow, with more room inside (20 pixels comfortable, 15 compact) and a 14-pixel semibold title; `variant="flat"`
  drops the shadow, for a card inside a card or a panel, `variant="inset"` makes a muted well, and
  `CardHeader variant="band"` sets the title on a muted strip across the card's top. `Page`'s title is 24 pixels, its
  content padded a step more, and it takes an `eyebrow` over the title, `meta` beside it, such as a Badge or the
  as-of date, and `tabs`, a line TabsList set along the header's foot. `Table`'s heading row sits on a muted band, and
  `Table` and `DataTable` take `density` (`condensed`, `default` or `relaxed`, for 24, 32 and 40-pixel rows in the
  compact density) and `striped`. `DataTable` sits in a frame of its own, its toolbar, rows and pages on the card's
  surface, with `framed={false}` for a table inside a card; its toolbar takes no room when it holds nothing. What to
  do: give a Card inside a Card, or a card in a panel, `variant="flat"`, and a DataTable inside a Card
  `framed={false}`.

- `Badge` is its text's height, 18 pixels in both densities, where its descenders clipped in the compact one, and
  takes `dot`, a small circle in its status colour before its word. `Button`'s `default` and `outline` are raised by
  the theme's shadow, `outline` on the card's surface, and `variant="destructive-solid"` is the full red, for the
  confirmation of what cannot be undone; `destructive` stays the quiet red for a row's action. `Alert` takes
  `appearance="quiet"`: the card's surface with only its icon, title and a rule along its start in the status's
  colour, for notices beside others. `TooltipContent` takes `shortcut`, keys in `useShortcut`'s form, shown as Kbd.
  `StatCard` takes `comparison`, a target or prior figure and the value's signed distance from it, and `size="sm"`,
  for a row of many, and sets its value in tabular figures. `DescriptionList` takes `layout="grid"`, a dense property
  grid of aligned columns.

- The shell recedes behind the page. A sidebar item at rest is muted and the current page's is the foreground colour
  at medium weight. The sidebar's header holds the app's mark before its name, the name's first letter on the brand's
  colour unless `AppShell` or `AppSidebar` takes a `logo`. In development and QA, `AppShell` draws the environment as
  a thin stripe across the top, with a badge naming it beside the app's name, and keeps the labelled bar for
  production; `EnvironmentBanner` takes `variant="stripe"` and `variant="badge"`, and `AppSidebar` an `environment`.

- Twelve icons join the set: `HeartIcon` and `HeartFilledIcon`, lucide's heart outlined and filled, for a favourite
  that is not and is chosen; `ThumbsDownIcon`, `Undo2Icon`, `ShuffleIcon`, `DicesIcon`, `SparklesIcon` (and its older
  name `StarsIcon`), `ImageIcon`, `ImagesIcon`, `ExpandIcon`, `CompassIcon` and `LandmarkIcon`.

- An app declares the preferences a first visit starts in on its `index.html`'s root element, in the cookie's form:
  `<html lang="en" data-default-preferences="dark.comfortable.full.desk">`. The head script applies them before the
  first paint, and `readPreferences`, the user menu and `followPreferences` read them wherever no choice is stored, so
  the page never flashes the library's defaults; the user's own choice still wins. `declaredDefaults`,
  `appDefaults` and `defaultPreferencesAttribute` are exported, and `parsePreferences` takes the defaults to fall back
  on. What to do: nothing, unless the app wrote preferences from its own code on a first visit, which it can now
  declare instead.

- Headings, and `Page`'s and `SectionHeader`'s titles, take the theme's heading face and weight, `font-display` and
  `font-(--font-weight-heading)`, which every shipped theme sets to its sans at 600, so nothing looks different; a
  theme's inputs take them as `fonts.display` and `fonts.headingWeight`. `TypographyEyebrow` is the small, spaced
  label over a title, in a `<p>`, as `Page`'s `eyebrow` sets it.

- `AppShell` takes `badges`, what each page's sidebar item shows at its end by the page's path, such as a count of
  what needs doing there, and `sidebarSections`, what the sidebar holds below the pages, such as saved views.
  `AppSidebar` takes them as `badges` and `sections`. `InboxIcon`, `SunIcon` and `UsersIcon` join the icons.

- `Board`, cards in columns and optionally in a lane per person or desk across them, for work laid out by stage. A
  card moves by the browser's own drag and drop or by its "Move to" menu, both through `onMove`; without `onMove` the
  board is read only. The arrow keys move the focus between cards, Enter opens one (`onOpen`) and Space chooses it
  (`onSelect`). An item's `section` heads a run of cards in a cell, such as an on-hold strip. It is DOM, with no
  motion or shadow, and each card is laid out only in view (`content-visibility`), for a desktop that draws on the CPU.

- Sharp edges of the preset's tasks: `vp run verify` formats and reports a file whose path holds a space, which it
  skipped, and reads a tool's JSON report past a note with a brace printed before it or a line after it; `vp run new
  form` holds a record's version out of sight only where the record always holds it and never as null, so the form
  it writes passes `tsc`; `vp run shot`'s `type:TARGET=TEXT` and `upload:TARGET=FILE` split at the `=` after a `)`
  that closes no bracket, as in a name `Smile :)`, and an upload of a file named `..trades.csv` is a file of the app;
  `vp run fixtures show OPERATION` takes the operation's fixture in `fixtures/` before a record of it in
  `.fixtures/`, where it refused, saying two answered. `@basis/create` refuses a file at the new app's name with one
  `ERROR` line. What to do: nothing.

## 0.1.0 - 2026-11-13

- `windowsSignIn({ tokenUrl })`, the adapter for the firm's Windows authentication: the token from the endpoint, kept
  in local storage, renewed before it expires and after an API's `invalid-token`, with the endpoint, its answer and
  the claims' names as options (`defaultClaims`). `SessionEndedError` is what an adapter throws when the sign-in
  system refuses; the shell answers it as an ended session, whose toast's action says "Sign in again". An adapter's
  `offersSignOut: false` hides the user menu's sign-out, and `renew(refused)` lets the shell send a refused request
  once more; `setTokenSource` takes the renewal as its second argument. An app's adapter is chosen in
  `src/sign-in.ts`: `fakeSignIn()` in `vp dev`, tests and a fixture build, `windowsSignIn` otherwise, and `vp run
  verify`'s build stage fails a production build that would still sign users in with `fakeSignIn`. What to do: add
  the template's `src/sign-in.ts` to an app whose `src/main.tsx` passes `fakeSignIn()`, set its `tokenUrl`, and pass
  its `signIn`; README "Sign-in" lists what to set when porting, and `vp run verify` names the app until it is done.

- A `User` holds `roles`, the token's, empty for `fakeSignIn` and `anonymousSignIn` unless given; `fakeSignIn`'s user
  may leave them out, and its token carries them. `useUser()` returns the signed-in user. A role decides what a page
  shows; the API stays the judge. What to do: an adapter of the app's own returns `roles` on its user.

- A generated hook's `error` is typed as what the client throws: `ApiError` of any problem, or another `Error`, where
  it was an `ApiError` of the operation's declared problems alone, which a 502 or a lost connection broke at run
  time. What to do: narrow with `isApiError(error)` before reading `error.problem`, and read a 422's fields with
  `fieldErrors`; the compiler names each place.

- Only a request that never reached the API is a network failure: `apiFetch` and `arrowResponse` throw it as a
  `NetworkError`, a `TypeError` whose `cause` is what `fetch` threw, and `isNetworkError` tells it. Any other
  `TypeError`, such as a bug in a query's `select`, is no longer retried or shown as "The server could not be
  reached". What to do: a test that stands for a lost connection with `new TypeError(...)` makes a `NetworkError`.

- `checkRoutes` and `renderApp` take `router`, the app's own router options, as its `router.ts` gives
  `createRouter`, or a function of `BasisApp`'s query client that makes them: `{ router: (queryClient) => ({ context:
  { queryClient } }) }`. What to do: an app whose router sets a `context`, a `basepath` or a search serializer passes
  them, so that its route tests run the router it ships.

- `checkRoutes(routeTree)` from `@basis/ui/testing` makes one test per route. Each renders the route on the fixtures
  in `fixtures/`, answered as `vp dev`'s fixture mode answers them, with no browser. It fails with an `ERROR` line on
  a request nothing answers, an error reported to telemetry, an error toast, a console error, a page still loading
  after 10 s, or an axe violation. A route with a parameter opens at a fixture's value for it, or at
  `checkRoutes(routeTree, { params })`, and is skipped without one. `expectAccessible(container?)` runs the same axe
  check in any test. A test leaves out the rules that need the page drawn with its stylesheet, colour contrast and
  target size among them, which `vp run shot` still checks. `basisTest()` adds a setup file that gives `checkRoutes`
  the fixtures. Fixture mode's `fixture.answered` event carries `problem`, the detail of its answer when nothing
  answers. What to do: add `src/routes.test.ts` with `checkRoutes(routeTree)`, as the template has it, and fix each
  line it prints; run `vp run sync` for the new line in `AGENTS.md`.

- `AppShell` titles the browser's tab by the page shown and the app: the route's `staticData` title, then `appName`,
  as "Positions · Workbench", or `appName` alone on a route with no title. What to do: give `appName` the name people
  read, and remove any code of the app's own that sets `document.title`.

- The preferences carry a theme. `Preferences` has a `theme`, one of `themeNames` (`default`, `desk` and
  `high-contrast`), which the cookie stores as a fourth part, `dark.compact.full.default`, and the head script puts on
  the root as `data-theme`; an older cookie, or one naming a theme no longer shipped, reads as the default theme. The
  user menu offers the themes. `BasisApp` takes `preferencesDomain`, such as `apps.example.com`, which puts the cookie
  on the parent domain the firm's apps share, so a choice made in one is every app's; on `localhost` the cookie stays
  the app's alone. A page follows another app's change at once over HTTPS, and otherwise when the user comes back to
  it. `vp run shot --theme NAME` takes any shipped theme, and a theme other than the default joins the files' names.
  What to do: add `theme` where you build a `Preferences`, such as `theme: "default"` or `defaultPreferences.theme`;
  and give every app on the firm's parent domain the same `preferencesDomain` once it is known.

- A field of `rateSuffixes` refuses a bare number: `25` is `"25" needs a unit: write 25% or 25bp.` rather than the
  fraction 25, or 2,500%; a bare `0` stands, and the echo under the field reads as a percentage, `= 0.25%` for
  `25bp`. `amountSchema(rateSuffixes)` and a FileImport column of it refuse the same text. A spread of `rateSuffixes`
  keeps the rule; amounts and par are unchanged. What to do: tell users of a rate field to type its unit, and give a
  rate column of an import file its `%` or `bp`; a default value set as a number is unaffected.

- The form fields take `optional` and `nullable`, as the schema says: an optional text, date, choice or security
  field holds `undefined` while empty, so the form submits no such key, and a nullable one `null`; `FormAmountField`
  takes `optional`. A field whose value type may be `undefined` or `null` must say which, or it does not compile.
  `FormSelectFieldProps` and the other fields' props types take the value type, `FormTextFieldProps<string |
  undefined>`. What to do: for each optional or nullable property of a form's schema, start the field's default value
  at `undefined` or `null` and pass `optional` or `nullable`; a field that held `""` for none of an optional property
  failed the schema or sent `""`.

- FileImport's preview shows "Sent as …" under a cell whose value the schema reads as something its text does not
  say, such as `5M` par as 5,000 or `FALSE` as true, so the user confirms what the app receives. Its `schema` prop's
  doc names `z.stringbool()` for a TRUE or FALSE column: `z.coerce.boolean()` reads any text, FALSE included, as true.
  What to do: replace `z.coerce.boolean()` in an import schema with `z.stringbool()`.

- Every input takes Select's two sizes, `size="sm"` and the default: `Input`, `InputGroup`, `AmountInput`, the date
  pickers, `NumberField`, `ComboboxInput`, `EntityPicker`, `SecurityPicker` and the form fields. `Input`'s `size` is
  no longer the HTML attribute's width in characters. What to do: an `<Input size={20}>` gives its width with a class,
  as `w-48`.

- Every component's props type is exported, named for it, as `ButtonProps`, `DialogContentProps` and
  `DataTableProps`. The lint refuses Radix's `asChild` with `basis/no-as-child`, whose line says to pass the element
  through `render`. What to do: replace `asChild` with `render={<Element />}`, and `ComponentProps<typeof X>` with
  `XProps` where it reads better.

- `Combobox`, and `EntityPicker` and `SecurityPicker` on it, draw at most 100 items unless `limit` says otherwise, and
  say under the list to type to narrow them once they reach it; a `Select` with more than 100 `items` reports an
  `ERROR` line to telemetry naming `Combobox`. What to do: a combobox that must show more sets `limit`; a long select
  becomes a combobox.

- `DatePicker`, for any date such as a maturity, and `MonthPicker`, for a month, beside `AsOfDatePicker`, whose props
  type is now exported as `AsOfDatePickerProps`. `DateRangePicker` gains the past month, three months and year among
  its presets, a range typed From and To, and Clear, which calls `onValueChange` with `null`. What to do: an
  `onValueChange` on a `DateRangePicker` takes `DateRange | null`; one typed to take only a `DateRange` fails the type
  check, and handles `null` as no range.

- A shortcut's keys follow one grammar, which the README's "Keys" states: modifiers `mod`, `ctrl` (the same key),
  `alt` and `shift`, then one character or a named key such as `enter`, `esc`, `space` or `f1`. An unknown modifier,
  such as `cmd+d`, is thrown in development and logged as an `ERROR` line in production, never bound to the bare key.
  `shift+1`, `+`, `shift+/`, `esc` and `space` now match, and `Mod+S` in capitals is a modified key. What to do: run
  the app in `vp dev` once; a shortcut that throws names its fix.

- `DataTable` pages 50 rows unless `pageSize` says otherwise, and shows its pages once it holds more rows than a page;
  a table of fewer rows looks as it did. Its state can be the app's: `sorting`, `filter`, `hiddenColumns`, `page` and
  `selectedIds`, each with its `on…Change` and a `default…` for a table that holds its own (`DataTableStateProps`).
  `filterBy={{ filters, values, fields }}` takes a FilterBar's values as `filterRows` does, and keeps the selection of
  the rows they hide. The text filter matches the text a cell shows, `5,000,000` or `99-16+`, not the value's digits,
  and filters once typing pauses, 200 ms, or at once on Enter; a column's `text` says what a `cell` of its own shows.
  `onRowClick` hears a click on a row but not on a control in it. The header stays in view as the rows scroll, once
  the table is given a height, as with `className="h-96"` or in a Page that fills the window. A column's `width` sets
  its width in pixels. A row's actions are asked for when its menu opens, not as each row draws. At its row cap, a
  first page, a key in the filter and a change of mode take a tenth of the main thread they did.
  `DropdownMenuContent` takes `anchor`, for a menu opened from an element that is not its trigger. What to do: pass
  `pageSize={2000}` where a table must show every row on one page; where a test reads a table's rows straight after
  typing in its filter, wait for them, as with `expect.poll`; give a column whose `cell` shows other text than its
  value a `text`, so the filter finds what users see.

- `onSelectionChange` reports the selected rows the filters keep, as the toolbar counts them, and is called again when
  a filter narrows them. What to do: an action on "the selected rows" now gets only those shown; pass the filter's
  text as `filter` and clear it first if a page means every row selected.

- `DataTable` with `data` `undefined` shows its loading rows unless `loading={false}` or an `error` is passed, never
  "No rows to show." What to do: pass the query's `error`, so a failed load shows it rather than loading.

- DataTable's text column takes `identifier: true`, which sorts it by code point, `037833100` before `912828XB1`, and
  `vp run new table` writes it for an id's or a security code's column; `compareIdentifiers` in `@basis/ui/utils`.
  What to do: add `identifier: true` to a column of CUSIPs, ISINs or ids.

- `percentChange` gains the reason `not-a-number`, for a change from or to NaN or an infinity. What to do: code that
  switches on its reason handles the new one; the compiler names each place.

- `@basis/parallax`: a layout typed by its dataset's rows. `useDataset<Position>(...)` gives a dataset whose `Grid`,
  `Pivot`, `Chart` and `useView` layouts name only `Position`'s columns, so a misspelt column, sort, filter, measure,
  format, cell kind or rule is a type error where it is written; a dataset with no row type takes any name, as
  before. `LayoutFor<TRow>`, `ColumnOf` and `AnyRow` are exported. About 40 internals moved from `@basis/parallax` to
  `@basis/parallax/internals`: `BrowserEngine`, `Connection`, the `ViewHandle` class, `decodeFrame` and the other
  decoders, `FrameError`, `decimalFromWords`, `exactDecimal`, `isNegativeText`, `pathValue`, `timestampText`,
  `layoutSchema`, the width keys, `trapReason`, `exportTypes`, and the theme's readers and style installers
  (`readTheme`, `readChartColors`, `defaultTheme`, `sameTheme`, `installTheme`, `tokenStyles` and their kin). What to
  do: an app that imported one of them imports it from `@basis/parallax/internals`; `ViewHandle` stays a type in
  `@basis/parallax`.

- A dataset's name is the page's key for its rows: two components that give one name different data both fail, with a
  reason that says to put what tells them apart in the name, where each showed whichever load finished last. A dataset
  whose page goes, and whose name the next page loads with other data, loads afresh rather than as a reload. What to
  do: a dataset that takes a parameter, such as a fund, puts it in its name: `` `positions-${fund}` ``.

- `useDataset`'s function source is given `{ signal }`, which aborts once nothing waits for the load, as when the
  source changes again or the component unmounts first; `SourceContext` is its type. What to do: pass it on, `async ({
  signal }) => arrowResponse(url, { signal })`, so the download stops; run `vp run sync` for the `show-data` skill's
  new sample.

- A source that hands back a response whose body was already read, or bytes that already moved to the engine, fails
  its load with a reason that says to return new ones from each call, where it waited for ever. What to do: a source
  that keeps one `Response` or `ArrayBuffer` returns a new one from each call.

- `@basis/parallax`'s grid heads a column the layout gives no title by its name made readable, `market_value_usd` as
  `Market value (USD)` and `position_id` as `Position ID`, and a zoned time by its place, `(New York)` for
  `(America/New_York)`; the Excel and CSV exports' headers and copies with headers say the same. Its body shows a
  skeleton while the first rows load, and says when no row matches. What to do: a test or a tool that reads an
  export's header row, or a grid's header or spoken cell by a column's name, reads the readable title, or the layout
  gives that column a `titles` entry of its own name.

- `@basis/parallax`: a response with no length, as a gzipped or chunked one is, and a table sent as one record batch,
  load with their columns copied a few times rather than once a batch or slice. A table sent as one batch still holds
  its whole stream in the engine's memory beside the table until it has loaded. What to do: an API that serves large
  tables writes them in batches of about 65,536 rows, as `write_table(table, max_chunksize=65_536)` does in pyarrow.

- A choice of every row, from the header's checkbox, is handed to the app again whenever a filter, a search or a
  reload changes the rows it covers: `onRowsChange` gets `{ all: true, keys, view }`, `view` being the layout's
  `filters` and `search` and how many `rows` the view shows, and `onSelectionChange` the keys again. Past 1,000,000
  rows an app that takes `onSelectionChange` is refused a check of every row, saying so. What to do: a bulk action on
  every row sends `view`'s filters and search with `keys` as the rows left out, as the README shows; `ChosenView` is
  its type.

- `Grid`'s `rowKey` works without `selectable`: every `onCellClick`, `onRowActivate` and `onContextMenu` then carries
  the row's `key`. A row event's `row` is the view row, which the next sort or filter gives another record. What to
  do: give a grid whose events open a record a `rowKey`, and name the record by `key`, never `rows[row]`.

- `ViewHandle.measure(from, to, of)` takes `{ series, y }`, the series by its value and the y column whose line it
  measures, where it took the series as a string; the Measure tool measures the line pressed, on any y column. The
  protocol's `MeasureChart` gains `y`, the y column by name, empty for the chart's first as before, an additive field.
  What to do: a page that called `measure(from, to, "AAPL")` passes `{ series: "AAPL" }`.

- A chart refuses a setting it does not draw, with what to change, where it ignored it: `stacked` on anything but a
  bar chart, and `y_right` on anything but a line or area chart. What to do: a layout that set either drops it, or
  draws its columns as the message says.

- `@basis/parallax`: when the engine stops on a fault of its own, the reason every view shows names it as an internal
  error, with what the engine said and where, and the worker logs it to the console; "most likely because it ran out
  of memory" is kept for a trap with no such message, which is what running out of memory is. An integer overflow in
  the browser stops the engine with an internal error that names it, as in the engine's tests, where it wrapped into a
  wrong number. What to do: report such an error with the steps that led to it.

- `vp run upgrade [VERSION]` refuses a working tree with changes not committed, naming the files, then installs
  `@basis/ui` and `@basis/parallax` at the new version, the latest release or VERSION, prints this changelog's
  entries after the installed version, runs `vp run sync`, installs again, moving the app's exact pins on `vite-plus`
  and `typescript` to the versions the new release needs, runs the codemods the releases in between ship, oldest
  first, and `vp run verify`, and ends with a summary of what it changed and what the entries ask of the app.
  `--dry-run` prints the entries, the steps and each codemod's change, line by line, and changes nothing. An upgrade
  that stops part-way names the steps that ran and those that did not, and how to undo it with git, and `vp run
  upgrade --continue` runs the rest. A changelog the installed version cannot parse no longer stops an upgrade, and a
  codemod that cannot change one file still writes the others. The first codemod, `fetch-rule-name`, renames
  `eslint/no-restricted-globals` to `basis/no-fetch` in the comments that turn it off; `basis/no-suppressions` still
  refuses such a comment, and its `ERROR` line says what replaces it. What to do: run `vp run sync` for the new lines
  in `AGENTS.md`, and upgrade with `vp run upgrade`, after `vp run upgrade --dry-run` to see what it will do; when an
  upgrade stops, do as its last `ERROR` line says.

- `vp run verify` runs every check, each stage to its end, then prints one summary: sync, client, fixtures, config,
  lint, types, tests, build, budget and suppressions, each failure one `ERROR` line with its file and line where the
  tool gives them. `--stage NAME`, once for each, runs those stages alone, and `--json` prints the report as one line
  of JSON, the type `VerifyReport` from `@basis/ui/preset`. `vp run check-full` is now `vp run verify`: it still runs,
  saying so. The commit hook runs `vp staged` and verify's fast stages, a few seconds, and the push hook every stage.
  What to do: call `vp run verify` in place of `vp run check-full`; run `vp run sync` to write the new hooks and the
  framework files' new first line, which names `vp run verify`; and write a test of each page, since an app with no
  test file fails the tests stage.

- `vp run verify`'s config stage refuses a `vitest.config.*`, a second `vite.config.*`, an `.oxlintrc*` or an
  `.oxfmtrc*` beside the framework's configuration, holds `optionalDependencies` to the list of packages an app may
  use, and refuses a dependency installed under an alias or from outside the feed. What to do: delete such a file, and
  install each named dependency with `vp add NAME@VERSION`.

- `vp run sync` keeps an app's own file at a path where it writes basis-ui's, such as a `CLAUDE.md` it did not write,
  and a file with changes git has not committed, naming each in an `ERROR` line; it writes the rest and exits 1.
  Before, it overwrote both and said only "Wrote X". It replaces the basis-ui block of an `AGENTS.md` saved with CRLF
  line endings, rather than adding a second, and `--check` names a file that differs only in its line endings as such.
  What to do: when it names a file, do as its line says.

- `vp run sync` no longer manages the `Dockerfile`, `Caddyfile`, `.dockerignore` and `azure-pipelines.yml`: the app
  owns them, may edit or replace them, and writes its own pipeline. The next `vp run sync` removes basis-ui's header
  from each that still has it, and `vp run verify` names one that does until then. The template keeps the Dockerfile,
  Caddyfile and `.dockerignore` as a starting point, and has no pipeline. What to do: run `vp run sync`, commit the
  files it hands over, and delete `azure-pipelines.yml` if the app has no use for it.

- A fixture's response can hold its body in a file beside it, `"body_file": "data/trades.arrows"`, with its
  `media_type`, for a body too large for base64 in JSON; fixture mode streams it, and `vp dev` and `vp run verify`
  name a fixture whose file is missing. The record format's JSON Schema gains the form, an additive change. The
  framework's `.gitignore` names `fixtures/generated/`, the folder for such files that a task of the app's own writes.
  What to do: run `vp run sync`.

- The framework's `.gitignore` names `.playwright-cli/`, `.vitest/`, `__screenshots__/`, and what an editor leaves:
  `.idea/`, `.vscode/`, `*.swp`, `.DS_Store` and `Thumbs.db`. What to do: run `vp run sync`.

- Three more skills, which `vp run sync` writes into the app beside `drive-the-app`: `build-a-page`, `show-data` and
  `verify-the-app`, and `AGENTS.md`'s block names them. Every skill's `description` is quoted, so a strict YAML parser
  reads its front matter. What to do: run `vp run sync`.

- `vp run shot` explains what it pictured. Beside `NAME.png`, `NAME.aria.yml` and `NAME.console.txt` it writes
  `NAME.network.txt`, each request to `/api` with its status and what answered it (`record`, `fixture` with its file,
  `generated`, `none` or `live`), and `NAME.axe.txt`, axe's accessibility check, whose every violation fails the shot
  with the rule, the element and the fix. New options: `--mode light|dark` and `--density compact|comfortable` (set
  through the preferences cookie; `--dark` and `--comfortable` still work), `--theme NAME`, `--selector CSS` for one
  element, several routes at once, `--all` for every route of the router, `--step` to click, hover, type, press or
  wait before the picture, as `--step 'click:Save'`, `--compare DIR` against baselines, with the count of changed
  pixels and `NAME.diff.png`, and `--json`, one line of the type `ShotReport` from `@basis/ui/preset`. Fixture mode's
  answers carry `x-basis-fixture-source` and `x-basis-fixture-file` headers. What to do: run `vp run sync` for the new
  `drive-the-app` skill, and fix what `NAME.axe.txt` lists.

- `vp run shot` fails a route that matches none of the router's paths, whose picture was the page not found, and
  `--all` keeps every other route's shot when one cannot be pictured, as when its load times out; both report a
  problem of the new kind `route` in `--json`. What to do: name a route the router has.

- `vp run doctor` checks more of the desktop: the Node that runs the tasks against what Vite+ needs, with `vp env on`
  as the fix; one HTTPS request to the registry, through `HTTPS_PROXY`, naming `NODE_EXTRA_CA_CERTS` when Node does
  not trust the certificate it gets, as behind a proxy that inspects TLS; and that Chromium starts, naming `playwright
  install-deps chromium` when it lacks a system library, as a fresh Ubuntu in WSL does. `vp run shot` and verify's
  budget name the same fix. What to do: run `vp run doctor` on a new desktop, and do as each `ERROR` line says.

- On Windows, where Playwright's Chromium is not installed, `vp run shot` and the budget use the installed Microsoft
  Edge, and say so; the line for a missing Chromium names `PLAYWRIGHT_DOWNLOAD_HOST` for a mirror. What to do: on a
  desktop that cannot reach Playwright's download site, set `BASIS_TEST_DOM=node` for `vp test`.

- `vp run new table|page|form NAME --operation ID` starts a page from an operation in `openapi.json`: a DataTable of
  the rows a GET answers, a card of the fields a GET answers, or a form for the body an operation takes, bound to the
  generated Zod schema, each number by its display format; with its test, a fixture whose body the schema accepts and
  its route in `src/routes.ts`. It passes `vp run verify` as written, and prints `vp run verify` and `vp run shot
  /NAME` to run next. `vp run fixtures new OPERATION [--status 404]` writes a fixture whose body the schema accepts,
  and `vp run fixtures check` checks every fixture. What to do: fixture mode and `vp run verify` now check each
  fixture's JSON body against its status's schema, so fix, or rewrite with `vp run fixtures new`, each one an `ERROR`
  line names; run `vp run sync` for the new lines in `AGENTS.md`.

- What `vp run new` writes passes `tsc` and the lint where it did not: a page passes an integer or choice path
  parameter as the API declares it, a form has a field for each optional and nullable value its body takes, text from
  the document with quotes, braces or apostrophes is escaped, a table names a row by its identifier fields or its
  whole value rather than by a column that repeats, a form's test expects what the form sends, and a fixture that
  answers the request already is used rather than made. The template gains `@tanstack/react-form`. What to do: in an
  app made before, run `vp add @tanstack/react-form` before `vp run new form`; pages written before are unchanged.

- `vp run client-pull` writes mocks that pass `tsc` and the generated client's own schemas: a property an API leaves
  out of `required` is left out of the mock, where it was set to `undefined`, which the model's type refuses, and the
  string formats the client checks, `time`, `time-local`, `date-time-local` and a `pattern`, are mocked with text it
  accepts. What to do: run `vp run client-pull`.

- The lint and the drift check close what probes found open, each with an `ERROR` line that ends in its fix. The lint
  refuses on a plain element `dark:`, `!`, selector variants such as `[&>*]:`, filters such as `grayscale` and
  `brightness-50`, `black` and `white`, and classes built from template strings (`basis/theme-classes`); dates shown
  with `toLocaleDateString`, `toLocaleTimeString`, `Intl.DateTimeFormat` or `Intl.RelativeTimeFormat`, and a step
  rounded by hand, as `Math.ceil(n * 100) / 100` (`basis/no-hand-rounding`); a call to the API other than through the
  generated client, with no `fetch` in `src/api` and no `XMLHttpRequest`, `WebSocket`, `EventSource` or
  `navigator.sendBeacon` (`basis/no-fetch`); every `oxlint-disable` and `eslint-disable` comment but
  `oxc/no-barrel-file`'s in `src/api`, and every `@ts-expect-error`, `@ts-ignore` and `@ts-nocheck`
  (`basis/no-suppressions`, and verify's suppressions stage, which `vp run review` counts); and an import of
  `recharts`, `react-hook-form`, `sonner` or React Aria. `vp run sync` writes `.gitignore`, `src/styles.css` and
  `tsconfig.json`, and `vite.config.ts` when it is missing, and `vp run sync --check` fails on a `vite.config.ts` beyond
  the preset, its plugins, its tests, a budget and `basisTest({ browser: false })`, and on a dependency that is not on
  `@basis/ui`'s list. `no-unknown-classes`, `no-arbitrary-values` and `no-inline-styles` no longer suggest declaring
  anything in `src/styles.css`, and `typescript/ban-ts-comment` and `typescript/prefer-ts-expect-error` are off in app
  code, since `basis/no-suppressions` refuses every `@ts-` comment. What to do: remove each comment those rules
  refuse, fixing what it hid; show dates with `DateTime` or `relativeTime` and round with `roundToTick`; call the API
  through the generated client; then run `vp run sync`, and fix what `vp run verify` still reports.

- `basis/no-suppressions` and verify's suppressions stage refuse a `@ts-expect-error`, `@ts-ignore` or `@ts-nocheck`
  on any line of a block comment, as TypeScript honours it, and verify reads each file's comments as the parser gives
  them, so a URL or `"src/*"` in a string no longer hides the comment after it; `vp run review` counts the comments
  the same way. What to do: remove what `vp run verify` now reports, and fix the type the compiler names.

- `cn` from `@basis/ui`, the class helper its components use, for an app's own elements: `cn("tabular-nums", pnl < 0
  && "text-loss")`. `vp run sync --check` refuses `cn`, `clsx`, `classnames` and `tailwind-merge` as dependencies, and
  names it as the fix. What to do: import `cn` from `@basis/ui` in place of any helper of the app's own that joins
  classes, and remove such a dependency with `vp remove NAME`.

- `basis/theme-classes` passes a comparison inside `cn(...)`, follows a `className` to the constant, object or helper
  of the file that writes its classes and reports a class there, reads the class strings a call passes a helper of the
  same file, as `cell("dark:bg-muted")`, and reports a class it refuses at the call. It checks an app's own components
  as it checks a plain element, and refuses classes from another module or a function's result, which no check can
  read. Behind a key chosen at run time or a helper it also refuses a palette colour, a hex value and an arbitrary
  value, which `@shadcn/lint` cannot see there. What to do: write a page's classes in its own file, and fix what `vp
  check` now reports where they are written.

- An import of `apiFetch` from `@basis/ui` or `@basis/ui/mutator` outside `src/api` fails the lint: a page calls the
  API through the generated client's hooks, which parse each answer by its schema. `basis/no-fetch` also refuses
  `fetch` through an alias of the global object or destructured from it, and `basis/no-hand-rounding` a floored value
  over a power of ten. What to do: replace a call to `apiFetch` with the operation's hook from `src/api/client.ts`.

- The template pins Node and pnpm as basis-ui's repo does: `.node-version` 26, `engines.node` `>=26.0.0`, and
  `devEngines.packageManager` pnpm 12.18.0. Its `preinstall` refuses an older Node with an `ERROR` line that names
  `vp env on`, since Vite+ in system-first mode runs whichever Node is on the `PATH`. `@basis/ui` names
  `engines.node`. What to do: an app made from an earlier template adds the same `.node-version`, `engines`,
  `devEngines` and `preinstall` to its own files.

- The READMEs' samples compile in an app, and a test holds them to it. Three were untrue: the saved-views sample
  parses a layout with `checkLayout` from `@basis/parallax`, as `layoutSchema` is not exported; `BasisApp` renders the
  `Toaster`, so an app raises a toast without rendering one; and a cell's filter text is written with `numberText`,
  since the lint refuses `toFixed`. The form sample types its `defaultValues` by the schema's input, as
  `z.input<typeof settlementForm>`. What to do: an app that copied the old saved-views or form sample makes the same
  change; one that renders a second `<Toaster />` inside `BasisApp` removes it.

- The template's pages are each a `Page`, and its bond's terms a `DescriptionList`, as the `build-a-page` skill says;
  its `AGENTS.md` says where the app's name goes, and every app's `index.html` names an icon. The `build-a-page` skill
  says how a form field declares itself optional or nullable, and that an identifier column takes `identifier: true`.
  What to do: run `vp run sync`; an app made from an earlier template may give its pages the same shape, and its
  `index.html` an icon of its own.

- The shell grows for a data app. Give each route's content a `Page`, with its `title`, `description` and `actions`,
  and `layout="fill"` for a grid, pivot or chart that fills the window; `layout="scroll"`, the default, scrolls the
  content under the header, and content that is not a Page scrolls in the shell as before. A Page's `breadcrumb`, such
  as a bond's name once its query has it, titles the page's breadcrumb. `AppShell` takes `header`, `sidebarHeader`,
  `sidebarFooter` (in the user menu's place) and `collapsible="icon"`, and a route's `staticData.group` puts its page
  under that heading in the sidebar. A `PaletteCommand` takes `keywords`, `group`, `icon` and `shortcut`; the
  shortcut runs the command with the palette closed. The page shown is a `ShortcutScope`, so a page's `useShortcut`
  keys are its own and win over the app's; `ShortcutScope` does the same for a part of a page. Two shortcuts with the
  same keys in one scope log an `ERROR` line naming both: give one other keys. The shell's tooltips open after 400 ms,
  and a neighbour's at once. `toastError` raised again for the same error within 10 seconds counts on the open toast.
  On the sidebar's icon rail, a group's last item takes the pointer under the next group's hidden label. The shell
  passes `vp run shot`'s axe check: it has one `main`, its header is the page's banner, and its sidebar is a
  complementary landmark named by the app. A paged `DataTable`'s navigation is named by its `label`, as "Coupons,
  pages", rather than "Pages", the sidebar's.

- `basis:sessionchange` (`sessionChangeEvent`) is raised on `window` whenever the signed-in user becomes another user
  or nobody, with `{ userId }` as its detail. What to do: nothing.

- A sign-in adapter written as a class works: the shell calls `signIn.token()` through the adapter. What to do:
  nothing.

- A 204, a 205, or any response with an empty body, whatever its content type, gives a generated hook `data`
  undefined, where a 204 that FastAPI sends as `application/json` used to fail after the write had happened. A failed
  response whose body is not the JSON it claims, or is empty, is an `ApiError` with its status, so it is retried or
  answered as any other. What to do: nothing.

- An error page with no problem details, such as an ingress's 403 over HTTP/2, is shown by its status ("You do not
  have access to this"), not "Request failed", and an `ApiError`'s message says the status. A 422 that is not the
  validation shape keeps its title and detail. What to do: nothing.

- `arrowResponse(url)` asks a dataset route for Arrow as the generated client does, under `/api` with the user's
  token, and returns the response with its body unread, for `@basis/parallax`'s `useDataset` to stream:
  `useDataset("trades", async () => arrowResponse(getTradesUrl()))`. Inside `BasisApp` it is retried, reported and
  answered as a generated hook's request is, where a dataset's failure reached only its grid. What to do: nothing; a
  page that read a large table through the generated call's `Blob` may move to it.

- A telemetry collector that throws no longer stops a failed mutation's toast, or replaces the mutation's error: the
  shell writes it to the console and carries on. `BasisApp` reports the page's uncaught errors (`source: "page"`) and
  unhandled rejections (`source: "unhandled-rejection"`). What to do: nothing.

- Toasts show over every popup and dialog's veil, on a new layer, `z-notice`, so a failed save's error toast raised
  from a form in a Dialog is read and clicked, and clicking it no longer closes the Dialog. What to do: nothing.

- The preferences cookie an app keeps for itself, with no `preferencesDomain`, ends in `.host`, as
  `dark.compact.full.default.host`, and is read before a shared one, so an app on a host under another app's shared
  domain keeps its own choice. What to do: nothing; a test that reads the cookie's value expects the mark.

- Two more themes ship beside the default, `desk`, dense and dark-first, and `high-contrast`. The default has a look
  of its own: a slate neutral, white cards on a grey page, a deeper blue brand, vivid in dark mode with dark text on
  it. A status's colour, `text-warning` and its kin, is now its ramp's text step, and its solid fills only the
  environment banner, so `bg-warning` and its kin are darker than they were. Figures are tabular across the page,
  table headings are small and muted, and icons draw at a 1.75 stroke. What to do: nothing, unless a test reads a
  colour or an icon's stroke; `vp run shot --theme desk` shows a page in a theme.

- `applyPreferences` dispatches `themeChangeEvent`, `basis:themechange`, on the root element once it changes the mode,
  density, motion or theme shown, and `@basis/parallax`'s canvases read their tokens again on it. Code that changes the
  theme's tokens another way, such as by setting a variable on a wrapper, dispatches it on the document.
  `@basis/parallax`'s grid rows are now a medium control's height, 28 px compact and 32 comfortable, so a page's grids
  are as dense as its forms. What to do: nothing, unless a test reads a grid's row height in pixels.

- In a browser without `Temporal`, such as Chrome or Edge before 144, the page shows a line that names the browser it
  needs and the one it found, in place of an empty page: the head script checks before the app's modules load. The
  README's "Browsers" states the floor, Chrome and Edge 144 or later. What to do: nothing; `vp dev` and `vp build`
  write the new head script.

- A page in fixture mode that the browser gives no service worker, such as `vp dev --host` opened over plain HTTP by
  hostname, says "Fixture mode could not start" and the address to open instead, where it was blank. What to do:
  nothing.

- `vp dev`'s body-file route, `__basis/fixture-body/`, serves only a file inside `fixtures/` or `.fixtures/` by the
  path it resolves to, where an encoded `/` or `\` let a request read any file the developer could. What to do:
  nothing.

- `vp build --mode fixtures` builds the app in fixture mode, as static files whose `/api` MSW's worker answers from
  `fixtures/` and orval's handlers, with the fixtures' body files beside the page, for a demonstration with no backend.
  `.fixtures/` is never built in. What to do: nothing.

- New: `FilterBar`, a page's filters over its rows, kept in its search parameters. Declare the filters with
  `defineFilters` (kinds `text`, `choice`, `multiChoice`, `dateRange`, `numberRange`), give the route
  `validateSearch: filterSearchSchema(filters)`, pass `useFilters(filters)` to the bar, and keep the rows with
  `filterRows(rows, { filters, values, fields })`. Back and Forward restore the filters, typing is one history entry,
  and a value a stale link holds that a filter cannot take opens as no filter. Each active filter is a chip that clears
  it, beside Clear all. `filters.values` is a `FilterValues`, plain JSON for a saved view to store; `filters.setAll`
  restores one in one history entry. See the README's FilterBar section. What to do: nothing.

- FilterBar's range of numbers never writes a range whose Min is above Max: what was typed stays, so `5` on the way
  to `5mm` no longer blanks both inputs, and once the range is left inverted Max says "Max is below Min." What to do:
  nothing.

- `filterRows` reads an instant's date range by its date in New York, as `DateTime` shows it, not by the UTC date its
  ISO text begins with: `2026-11-10T01:30:00Z` is 9 November. What to do: nothing; a page that filtered timestamps by
  their UTC date now filters by the date it shows.

- Form fields bound to a TanStack Form field: `FormTextField`, `FormAmountField`, `FormDateField`, `FormSelectField`
  and `FormCheckboxField`, with `submitErrors` and `errorsOnFields` for a 422's errors; `UnsavedChangesGuard`, which
  asks before a page with unsaved changes is left; and `TypedConfirmDialog`, which asks for a name to be typed before
  an action that cannot be undone. `vp run new form` writes its fields with them, so a new form is a third the size.
  What to do: nothing; a form that binds its own fields can use them, as the README's "Building a form" shows.

- `FormSecurityField`, SecurityPicker bound to a TanStack Form field as the other form fields are, holding the chosen
  security's identifier, `itemKey`'s unless `itemValue` says otherwise. It shows the form's value: an edit form opened
  on an identifier finds its security through `search`, and `form.reset()` empties the picker with the field. What to
  do: nothing.

- `FormDateField` clears a date it refused, and its reason, on `form.reset()`. What to do: nothing.

- `AmountInput` keeps what was typed while a parent that keeps only numbers maps text to `null` or ignores it, so `-`,
  `(` and `1,` no longer vanish on the way to a number; a date field keeps a refused date and its reason while its
  parent ignores `null`. A value the parent sets otherwise replaces them. What to do: nothing; a page that kept an
  AmountInput uncontrolled to avoid this may hold its number.

- `parseAmount`, AmountInput and `amountSchema` refuse digits too many for a double, which read as `Infinity` and were
  sent as `null`. What to do: nothing.

- DateRangePicker's typed range and TypedConfirmDialog no longer submit a `<form>` they are rendered in: their own
  submit stops there. TypedConfirmDialog never confirms an empty `confirmText`, and matches a name with doubled or
  trailing spaces as its label shows it. What to do: nothing.

- DateRangePicker's presets never commit a range outside `min` and `max`: they count to the last business day on or
  before `max`, and a preset still outside the field's dates is disabled. What to do: nothing.

- MonthPicker's keyboard never leaves the months it takes: it opens on the month, or this one, within `min` and `max`,
  the arrows stop at a bound, and a year with no month it takes cannot be stepped to. What to do: nothing.

- MultiSelect says "All" and ticks Select all only when every option is chosen, not when as many values are held, so a
  saved value an option no longer has is not counted. What to do: nothing.

- A `SecurityPicker` with `multiple` takes a list of identifiers pasted at once, as copied from a sheet, and adds every
  security it finds, saying under the picker which identifiers found none. `EntityPicker` takes `onPaste`. A pasted
  list keeps a chip removed or added while it is looked up, stops when the picker goes, runs at most six searches at
  once, and searches through the app's query client. What to do: nothing.

- `MultiSelect`, several choices from a short list with "Select all" and a count; `NumberField`, Base UI's number field
  with buttons that step it; and `Toolbar`, with `ToolbarButton`, `ToolbarGroup` and `ToolbarSeparator`. What to do:
  nothing.

- `Tree` and `TreeSelect`, a node of a hierarchy, such as a book under its desk, chosen on the WAI-ARIA tree view's
  keys, with `TreeNode` for its nodes. What to do: nothing.

- `HeatCell`, a value's heat filling a table's cell on the theme's sequential or diverging scale, its ink measured to
  read on its step in the theme and mode shown; and `DescriptionList`, a detail page's facts, each term beside or
  above its value. What to do: nothing.

- `StatCard`, a dashboard's figure: its value in large tabular figures, its change with an arrow, a sign and the gain
  or loss colour, `rising: "loss"` turning that round, and its recent values as a sparkline, with a skeleton while it
  loads. What to do: nothing; a KPI card built from `Card` and `Sparkline` by hand can become one.

- `DataTable` sorts and filters by its columns' values as they are now when the columns change and the data does not,
  such as a spread from a benchmark the user changed, or names a second query brought. What to do: nothing.

- A DataTable state prop the app sets back to `undefined`, such as `page || undefined` or a saved view with no
  `filter`, returns the table to its default rather than to the table's own last copy. What to do: nothing.

- Shortcuts no longer repeat while a key is held, never run for a key a grid or chart already handled, and none run
  while a modal dialog is open. What to do: nothing.

- `SavedViews`, a menu of a page's saved views, with `browserViewStore` for this browser alone and `apiViewStore` over
  the app's API: apply a view, save the page's state as a new one, save changes to, rename, make the default or delete
  the one shown. A view's state is any JSON, a grid's, pivot's or chart's layout or a table's with its filter bar's
  values, read back through the page's own `parse`. What to do: nothing; `vp run docs SavedViews` shows it.

- SavedViews holds the view shown: stopping the default no longer deselects it, and a default another tab sets is not
  taken for this tab's view. A failed load says so in the menu, and a default that arrives after the user has changed
  the page's state is not applied. Its name dialog no longer submits a `<form>` SavedViews sits in when a view is saved
  by Enter. What to do: nothing.

- `browserViewStore` never writes back less than it read: a view the page's `parse` refuses, and a default it cannot
  show, stay stored, and unreadable text is kept aside under `KEY:unreadable:TIME` before a write replaces it. What to
  do: nothing.

- The sidebar and Ctrl+K list a nested route tree's pages once each: an index route under a parent by its parent's
  path, marked on the pages below it, and never a titled root or pathless layout route, whose titles stay their
  breadcrumbs'. What to do: nothing; an app that titled a layout route to hide its index loses the extra item.

- In a window under 768 px, choosing a page from the sidebar's sheet closes it. What to do: nothing.

- `parseCsv` refuses a quoted field that never closes at once, however long it runs, where a truncated file froze the
  tab. What to do: nothing.

- `readWorkbook` never rejects: a damaged archive, a part name with a stray `%`, a date past 9999 or a sheet whose few
  cells sit far apart (at column XFD) is `{ ok: false }` with a reason, or a problem of its cell, and a sheet's records
  hold no more fields than its cells bound. A sheet named with what looks like an attribute reads its own cells. What
  to do: nothing.

- `deepEqual` compares Sets of objects that share a sub-object by what each holds, where a pair that once differed
  could be taken as equal. What to do: nothing.

- `stableStringify` writes an array's hole as `null` and a boxed primitive as its value, as `JSON.stringify` does.
  What to do: nothing.

- `shares` reads any number of values; it overflowed the stack past about 120,000. What to do: nothing.

- `formatThirtySeconds` keeps an exact tie at half an eighth a tie under a rounding other than half away from zero,
  and writes NaN and the infinities as `—` rather than throwing. What to do: nothing.

- `settlementDate` from a closed trade date counts its cycle from the next business day, so T+1 from a Saturday is
  Tuesday, not Monday. What to do: nothing, unless a page relied on the old day.

- `relativeTime` says "yesterday" only for the day before on New York's calendar (`timeZone` for another), and
  `isStale` takes a threshold in weeks or months without throwing. What to do: nothing.

- `ParallaxProvider` drops every dataset and view when `@basis/ui`'s shell says the signed-in user changed, with its
  `basis:sessionchange` event on the window, and each dataset loads again for the user now signed in, one that failed
  for want of a sign-in among them. What to do: nothing.

- `ParallaxProvider` mounts in the Node DOM that `BASIS_TEST_DOM=node` runs tests in: with no Web Worker it starts no
  engine, and its datasets wait as `loading` without calling their sources. What to do: nothing; a route check of a
  page with a grid now passes there.

- A view the engine refused to open, such as one whose saved layout names a column the API dropped, opens once its
  layout is corrected, and a view that refused a change draws again on the layout the engine kept. What to do:
  nothing.

- `Grid`, `Pivot` and `Chart` take `onError`, called with the reason they show in place of their data, or for a
  change the engine refused, each time it changes, and with null once it clears. What to do: nothing; a page that
  restores a saved layout may reset it there.

- A dataset whose fetch is on its way when the engine gives its memory back, in a planned restart, loads on the new
  engine rather than failing; `Restart`, which `ParallaxClient.onRestart` hears, gains `planned`. A dataset whose last
  component unmounts while its fetch is on its way is not loaded when the bytes arrive. What to do: nothing.

- Parallax gives up recovering from an engine that keeps running out of memory after the third restart in a run, each
  within five minutes of the one before, where it was three within a minute, so a large table that traps the engine
  each time it loads again stops being fetched. What to do: nothing.

- `reload()` reloads a dataset for every component that shows it, and components that show the same data share one
  load however many restarts each has seen. Bytes past the byte limit are refused before they are copied. What to do:
  nothing.

- `ParallaxClient`, `useParallaxClient`, `ClientOptions` and `Restart` are no longer exported from `@basis/parallax`,
  since closing the engine, or loading and unloading behind the hooks, left them showing what it no longer held; they
  are in `@basis/parallax/internals`. `ViewHandle` is a type of what a view's `handle` offers, without the methods the
  engine's connection calls, and `ChartWindow` and `Measurement` are exported. What to do: nothing; a tool that needs
  the client imports it from `@basis/parallax/internals`.

- `@basis/parallax` exports `PerformanceOverlay`, the demo's performance overlay, for an app to show from a tool such
  as a palette command; every grid's drawing counters reach it with no `ref`. What to do: nothing.

- `@basis/parallax`'s grid: a right click on a cell opens its menu (copy, copy with headers, filter by the value or
  exclude it, sort, pin, fit, export, and the app's `contextMenuItems`); `onCellClick`, `onRowActivate` and
  `onContextMenu`; `GridHandle.scrollTo`, `getSelection` and `copy`; and a drag that selects past the edge scrolls. A
  layout's `cells` draws a column as a data bar, a heat fill, a badge, a sparkline or a link, and its `rules` style
  cells by value, in the grid and in the Excel export; the theme gains `positive`, `warning` and `info` inks and their
  tints. Row selection holds every row but some: `onRowsChange` gets a `RowsChosen`, and `selected` takes one, so the
  header's checkbox checks every row of a flat view without fetching a key. What to do: nothing.

- With `selectable="single"`, the row chosen stays chosen through a sort, a filter or a reload; it changes only when
  the user moves the focus. What to do: nothing.

- At 125 % and 150 % scaling, past about 535,000 rows, a click, a hover or a menu lands on the row drawn under the
  pointer, where it could take the row below. What to do: nothing.

- A column's typed condition is read as the column shows its values: separators, `%`, `bp`, `K`, `M`, `B`, 32nds and
  parentheses, and a bare number in a percentage, basis-point or abbreviated column at the column's scale, so 5 in a
  yield shown as 5.25% means 5%. A value the engine refuses shows its reason beside the box. Escape cancels a typed
  value, and leaving an unchanged box no longer clears a filter. What to do: nothing.

- "Filter by" and "Exclude" filter by the cell's exact value, so a time, a decimal shown with separators and a large
  integer filter as they should. What to do: nothing.

- A grid's copy prefixes a text cell that starts like a formula, `=`, `+`, `-` or `@`, with `'`, as `@basis/ui`'s CSV
  and TSV writers do, so it pastes into Excel as text; numbers are copied as they are. The menu's Copy and
  `ref.copy()` say in the status bar why a copy failed, and a selection is kept to the cells the view has after a
  filter or an ungroup, so it copies. What to do: nothing.

- A cut cell's tooltip goes when the grid scrolls, rather than staying beside another row's cell with the number of
  the one it was about, and rows a late frame fills are drawn rather than left blank. What to do: nothing.

- The grid's keyboard: Ctrl+Space checks every row, as the header's checkbox does; Enter on a link cell clicks it;
  Shift+F10 or the Menu key opens the focused cell's menu; with nothing selected the first key selects the first cell
  rather than activating or moving from row 0; Alt with an arrow is the browser's again. A screen reader hears how the
  focused cell's column sorts and filters. What to do: nothing.

- A layout the engine refuses, such as a saved one whose sort or pin names a column the data dropped, shows its reason
  with a button that clears its sorts, filters, groups and pins. What to do: nothing.

- An auto-height grid grows to 8,192 CSS pixels at most, whatever its `maxHeight`, so its canvas stays within what a
  browser draws. The last column shown can no longer be hidden, which showed every column. What to do: nothing.

- A grid's "rows to come" no longer reads low for a compressed response from another origin: its length counts only
  when the API exposes `Content-Encoding` as `identity`. What to do: nothing.

- A chart whose values are a few units in the last place apart, such as a sum of weights that reads 1, no longer hangs
  the tab: it draws a flat line on an axis centred on the value. Values past a thousand trillion, or a range finer than
  twelve decimals, label their axis in scientific notation. What to do: nothing.

- A line or area chart's `hidden` holds each series by its key: the series column's value on a chart of one column,
  such as `"AAPL"`, the column's name for a series not split, and the column and the value, as `"close AAPL"`, on a
  chart of several. A series hidden by its legend label, as saved layouts hold them, is still hidden. Hiding a series
  hides its indicators and events with it, and the measure tool measures the series pressed. What to do: nothing; a
  layout written by hand may name its series by key.

- A bar chart, heatmap, pie or waterfall draws every group of its grouped view, up to 2,000 groups and 400 series,
  where it drew the first 499 groups without a word. Past the limit it draws none and says what to change in place of
  the plot. What to do: nothing; a chart of more groups filters its rows or keeps the largest with `top_n`.

- `<Chart rows>` reads only the columns it plots, so an API's typed rows, with optional or nested fields, are taken as
  they come; `ChartRow` is any object. A column of mixed values, or a date that is no day, shows in place of the plot
  and goes to `onError`, where it threw from render or drew from 1970. Text dates are dates on every chart, a
  waterfall's included. Each chart keeps its own table, so a page of many small charts loads each once. What to do:
  nothing; a line of text tenors gives `settings={{ axis: "tenor" }}`, as the chart now says.

- A histogram or area on a log axis shows its smallest values, such as a bin of one row, where they had no height; a
  scatter's log axis fits its dots though one is at or below zero, and a density, which stays linear, says so. What to
  do: nothing.

- Over a chart that shows everything, the wheel scrolls the page, and with Ctrl, Cmd or Alt the wheel and the keys are
  the browser's (zooming the page, going back). A pan that loses its pointer, as to a remote desktop's change of focus,
  ends. What to do: nothing.

- A pie labels its slices with shares only when its second measure is the first's share of the grand total, and with
  their values while a slice is hidden, where it labelled a half of the ring "25.0%". What to do: nothing; a pie that
  wants shares gives `{ ...first, show_as: "percent_of_grand_total" }` as its second measure.

- A chart's text alternative reads a histogram's rows and fullest bin and a density's dots, and leaves out what the
  legend hides. Crosshairs move together only between charts whose axes share a calendar, session or tenor spacing.
  What to do: nothing.

- `@basis/parallax` loads Arrow it refused or trapped on before: a dictionary-encoded text column that is null in every
  row, as `dictionary_encode()` of an empty column or an all-null pandas categorical sends it, and an Arrow `null`
  column, which loads as text with every value blank. A table whose columns repeat a name is refused, naming the
  column, where it showed the first column's values twice. What to do: nothing; an API that sends a repeated name gives
  each column its own.

- A chart leaves out a date or instant more than a million days from 1970, before year 1232 or after 4707, as it leaves
  out a null, where one such value, such as a 9999-12-31 sentinel or nanoseconds sent as microseconds, stopped the
  engine; the grid still shows such a value as out of range. What to do: nothing.

- `@basis/parallax`: a grouped grid or pivot whose groups' totals would take more than 256 MB, such as a million rows
  grouped by their own id with float sums, is refused with a message that says so and what to change, where it could
  stop the engine. A text column whose values change on every reload no longer grows the engine's memory with each.
  What to do: nothing; a layout refused this way groups by fewer or coarser columns, or filters first.

- `vp run verify` and `vp run budget` end, with their `ERROR` line, when Chromium cannot start; before, the budget's
  server held the task open and the push hook hung with it. What to do: nothing.

- `vp run verify`'s client and lint stages fail when their tool fails with no report to read, as a client check whose
  child cannot start, or a lint whose type-aware pass crashes; before, both passed. What to do: nothing.

- `vp run doctor`, `vp run upgrade` and verify's record name git's own refusal of a clone, such as one it holds to be
  another user's, with `git config --global --add safe.directory`, rather than calling it no clone; and the files not
  committed that stop an upgrade or a record, with `.git/info/exclude` for a file git should never see. What to do:
  nothing.

- A task whose scratch folder a virus scanner holds a moment too long no longer fails for it: the folder is removed
  with retries, and left to the system when it cannot be. What to do: nothing.

- `vp run shot` stops the `vp dev` it started, and everything that one started, on Windows too, and when it is
  interrupted; before, on Windows, the task wrote its files and never exited, leaving a dev server on the port. It runs
  `vp dev` from the app's own Vite+. `vp run shot /route` in Git Bash, which rewrites the route into a Windows path,
  takes the route back. What to do: nothing.

- `vp run docs NAME` prints one component, hook, function, type or module from the installed catalogue, such as `vp
  run docs Select`, `vp run docs numberText`, `vp run docs DataTableColumn` or `vp run docs dates`: what it is for,
  when to use it, what goes with it, its props with their defaults, its variants and an example. `vp run docs --search
  WORDS` finds entries and README sections by what they are for, and `--json` prints either as JSON. A name it does
  not have fails with the closest names it has. README sections print as before, by `ui/SLUG` or `SLUG`. What to do:
  nothing.

- `@basis/ui/catalogue.json` is now `basis-ui-catalogue/2`. A component lists the props it takes from Base UI, with
  `from: "@base-ui/react"` and their `default`, so `Select` shows `items`, `value` and `onValueChange`; `extends` keeps
  only what is not listed, such as `ComponentProps<"div">`. Components gain `module`, `use` and `with`. New lists:
  `functions` (hooks, functions, classes and constants, with signatures), `types` (every type an entry names, with its
  fields, such as `DataTableColumn` and `DisplayFormat`) and `modules` (each subpath and what it is for).
  `@basis/parallax`'s components, hooks and types, every `LayoutInput` field among them, are in it under `module:
  "@basis/parallax"`. A reader of format 1 reads `components[].props` and `icons` as before. What to do: nothing.

- The lint asks less of a page and says more when it refuses one. In app code a function may run to 200 lines, blanks
  and comments aside, with a complexity of 30 and 4 parameters; `a`, `b`, `e`, `k`, `v` and `_` are names; a number
  inside JSX needs no name; and only exported functions need a return type. A class that restyles a component names
  its variants and sizes and `vp run docs NAME`; a raw colour or a missing shadow names the tokens it means, such as
  `text-loss` or `bg-destructive` for red, and `shadow-sm` or `shadow-md`; `fetch` is refused by `basis/no-fetch`, so
  a disable comment for it names that rule, not `eslint/no-restricted-globals`. What to do: nothing.

- A UI repo is made with `vp dlx @basis/create NAME`, `@basis/create`'s own creator, which copies the template into
  the folder NAME, renames `_gitignore` to `.gitignore`, names the package and the page after the folder, and runs
  `git init`; CI makes an app with it from the packed packages, on Linux and on Windows, and runs `vp run verify`,
  `vp run shot --all` and `vp build` in it. `vp create @basis:app` no longer offers the template: Vite+ 1.5.0 rewrites
  every app it makes into a configuration the drift check refuses. What to do: nothing; an app with no `.gitignore`
  runs `vp run sync`, which writes it.

- The template's sample, and the example, pin basis's example API at its release, `v0.1.0`: its numbers may be null,
  and its coupons show every kind of display format. What to do: nothing; an app made from the template before has its
  own API's document.

- The README holds only what an app needs. How the package is built and how a component or icon is added moved to
  basis-ui's `packages/ui/CONTRIBUTING.md`, which does not ship. What to do: nothing.

- `@basis/ui`'s package carries culori's licence, in `licenses/culori/LICENSE`, beside the code its build bundles from
  it. What to do: nothing.
