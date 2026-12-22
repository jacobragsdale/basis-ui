# Changelog

What an app sees change in `@basis/ui`, newest first. Each entry that breaks something shows the old code and the new.

## 0.3.0 - 2026-12-21

Large tables load and reload sooner, in less memory, and hold up the page less. Nothing was removed.

### Changed

- A dataset's source is given a `fetch` beside its `signal`, which sends the request from the engine's worker, so that the
  page's own thread reads none of the data. Pass both on to `arrowResponse`. A source written the old way still works,
  through the page.

  ```tsx
  // Before
  useDataset("trades", async ({ signal }) => arrowResponse(getTradesUrl(), { signal }));
  // After
  useDataset("trades", async (load) => arrowResponse(getTradesUrl(), load));
  ```

  A test that calls a source itself passes it a `fetch` too.

- A reload of a dataset with no `primaryKey` compares the rows by their position and changes only those that differ, where
  it replaced the whole table.

### Added

- The analytics guide shows how an API writes a table so that its first rows show soonest.

### Fixed

- A reload holds only the rows it changes beside the table, where it held a second copy of the table until it applied.
- Scrolling a grid no longer keeps each frame it drew in memory until the grid next changes.

## 0.2.0 - 2026-12-21

Every build from 2026-11-13 to this one was labelled 0.1.0, so an app may be moving up from any of them. Run
`vp check` after installing: a removed name or a changed prop is a type error.

### Removed

| Removed                                                                                                                                                                          | Use instead                                                                                                                                                                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DataTable`, `FilterBar`, `defineFilters`, `filterRows`, `useFilters`, `SavedViews` and their stores                                                                             | `Grid` from `@basis/ui/analytics`, which sorts, filters and exports. For a few hundred rows, `Table` with `sorted` and `onSort` on `TableHead`, `selected` and `onSelect` on `TableRow`, and `SearchInput` and `FilterChip` |
| `FormTextField`, `FormSelectField` and the other `Form…Field` components                                                                                                         | `form.Field` around `Field`, `FieldLabel`, a control and `FieldError`, as the README's form shows                                                                                                                           |
| `EntityPicker`, `SecurityPicker`, `TreeSelect`                                                                                                                                   | `Combobox`                                                                                                                                                                                                                  |
| `DateRangePicker`, `AsOfDatePicker`, `MonthPicker`                                                                                                                               | `DatePicker`, one for each end of a range                                                                                                                                                                                   |
| `NumberField`, `Price32Input`, `TimeInput`                                                                                                                                       | `AmountInput` with `amountSchema`; `Input` with the schema of its text. `Price32` still shows a price in 32nds                                                                                                              |
| `Drawer`, `Menubar`, `NavigationMenu`, `Item`                                                                                                                                    | `Sheet`, `DropdownMenu`, the sidebar, `Card` or `Table`                                                                                                                                                                     |
| `HelpTooltip`, `EnvironmentBanner`, `Formatted`                                                                                                                                  | `Tooltip`; `AppShell`'s `environment`; `Money`, `Num`, `Pct` and `Bps`                                                                                                                                                      |
| `Board`, `MasterDetail`, `Resizable…`, `Timeline`, `Tree`, `Sparkline`, `HeatCell`, `AuditDiff`, `MakerCheckerBanner`, `MarketStatusBadge`, `AspectRatio`                        | Nothing. Copy the component from the tag `pre-simplify` into the app that needs it                                                                                                                                          |
| `Accordion`, `Avatar`, `CellBar`, `Collapsible`, `ScrollArea`, `Slider`, `Toolbar` and the sidebar parts no app used                                                             | Nothing, or Base UI's own part                                                                                                                                                                                              |
| `Command` and its parts                                                                                                                                                          | `CommandPalette`                                                                                                                                                                                                            |
| `FileImport`, `readWorkbook`, `parseCsv`, `toCsv`, `toTsv`, `downloadBlob`                                                                                                       | Nothing. `Grid` and `Pivot` export CSV                                                                                                                                                                                      |
| `useFormDraft`, `useLivePolling`, `useInstrumentChannel`                                                                                                                         | Nothing; `refetchInterval` on the operation's hook polls it                                                                                                                                                                 |
| `encodeLayout`, `decodeLayout`, `PerformanceOverlay` and `MeasureOf` in `@basis/ui/analytics`                                                                                    | A layout is plain JSON: keep it with `JSON.stringify`                                                                                                                                                                       |
| `defineTheme`, `token`, `basisTheme`, `chartColors`, `tokenProperties`, `useParallaxTheme`, their types, and `ParallaxProvider`'s `theme` and `scheme`, in `@basis/ui/analytics` | Nothing: a grid or a chart draws in the page's theme and follows its mode                                                                                                                                                   |
| `themeNames`, `ThemeName`, `theme` in `Preferences`, `data-theme`                                                                                                                | Nothing: Ink is the only theme. A cookie that names one still reads                                                                                                                                                         |
| `@basis/ui/dates`, `@basis/ui/securities`                                                                                                                                        | `Temporal`; a Zod schema in the app                                                                                                                                                                                         |
| `debounce`, `throttle`, `sleep`, `pick`, `omit`, `entries`, `stableStringify`, `sortBy`, `keyBy` and the rest of `@basis/ui/utils` but `keys` and `mapValues`                    | The platform's own: `toSorted`, `Object.groupBy`, the `Set` methods                                                                                                                                                         |
| `vp run verify`, `shot`, `docs`, `new`, `sync`, `fixtures`, `budget`, `doctor`, `upgrade`, and the preset's `budget`                                                             | `vp check`, `vp test` and `vp build`. Delete the files `vp run sync` wrote and any hook that calls these                                                                                                                    |

### Changed

- Icons come from `lucide-react`. The names `@basis/ui` exported are the same, but for `DicesIcon`, `HeartIcon`,
  `HeartFilledIcon`, `ImageIcon`, `ImagesIcon` and `ThumbsDownIcon`. An app may import any other from `lucide-react`, once
  it is in the app's own `package.json`.
- `QueryState` gives its children the response's body when it is passed a generated hook's result.

  ```tsx
  // Before
  <QueryState query={useListDesks()}>{(response) => <Desks desks={response.data} />}</QueryState>
  // After
  <QueryState query={useListDesks()}>{(desks) => <Desks desks={desks} />}</QueryState>
  ```

- `ToggleGroup` takes one value, and a list only with `multiple`. The value is null once the pressed toggle is pressed
  again.

  ```tsx
  // Before
  <ToggleGroup value={[view]} onValueChange={([next]) => setView(next)}>
  // After
  <ToggleGroup value={view} onValueChange={(next) => setView(next ?? view)}>
  ```

- `Badge`'s `secondary` variant is `neutral`, the word `StatusDot` uses, and so is a plain toast's `data-variant`, which
  was `default`. A toast for an error takes the type `destructive`; `error` still works.
- The stylesheet has no `content-auto` utility: put `content-visibility: auto` in the app's own CSS.
- `AmountInput` refuses `min`, `max` and `step`, which it ignored. Put limits in the schema:
  `amountSchema(suffixes, { min: 0, max: 100, tick: 0.125 })`.
- `UnsavedChangesGuard` asks only when the path changes, not the search string.
- A shortcut on Enter or Space leaves both keys to a focused button, link or other control.
- A page's header is one line when its `layout` is `fill`, which leaves more height to the grid.
- `apiFetch` gives data of its `schema`'s type, and `unknown` without one, where `apiFetch<Trade>(url)` took the caller's
  word. The generated hooks are the same.
- `StatCard` has no `trend`, and its change and `MetricStrip`'s are both `data-slot="stat-change"`.
- The lint refuses a raw `<select>`, `<input>` or `<textarea>` in an app and names the component to use.
- `monaco-editor` is an optional peer. An app that imports `@basis/ui/editor` adds it: `vp add monaco-editor@0.58.0`.
- `Markdown` keeps only what a README needs: no styles, forms, media or embeds, and no class or `data-` attribute. Every
  id has a prefix. Its `anchors` prop is gone, since headings always have ids. In place of `renderMarkdownHtml(text)`,
  render `<Markdown content={text} />`.
- `Markdown`'s `onOpenPath` gets the link's fragment as its second argument.
- `MarkdownPreview` is `Markdown` at full width, so it blocks images from other sites and leaves quotes, dashes and bare
  domains as they are written.
- A Mermaid diagram that holds a web address shows as its source unless `externalImages="allow"`.
- `DiffEditor` is read-only unless it has `onChange`, where it took edits and dropped them.

  ```tsx
  // Before
  <DiffEditor original={before} modified={after} readOnly={false} />
  // After
  <DiffEditor original={before} modified={after} onChange={setAfter} />
  ```

- A pivot's measure holds its own title and width. The layout's `titles` and `column_widths` are for columns, and a
  layout saved by an earlier version is brought up to date when it is read.

  ```tsx
  // Before
  const layout: LayoutInput = {
    measures: [{ aggregate: "sum", column: "par" }],
    titles: { "sum(par)": "Par" },
    column_widths: { "__measure:0": 120 },
  };
  // After
  const layout: LayoutInput = {
    measures: [{ aggregate: "sum", column: "par", title: "Par", width: 120 }],
  };
  ```

- A bar chart, heatmap, pie or waterfall of a page's own `rows` asks for an `aggregate` when two of them share an x,
  where it added them.

  ```tsx
  // Before
  <Chart rows={rows} kind="bar" x="sector" y="pnl" />
  // After, when several rows share a sector
  <Chart rows={rows} kind="bar" x="sector" y="pnl" aggregate="sum" />
  ```

- A dataset whose reload fails keeps its rows and stays `loaded`: read `refreshError`, not `status === "failed"`.
- A `rowKey` that names no column is an error, and so is `log_y` on a bar chart, heatmap, pie or waterfall.
- A pivot's headers, menus, chips and exports say `Sum of Market value (USD)`, not `sum(market_value_usd)`, unless the
  measure has a title. An integer `rowKey` shows as `100000`, not `100,000`, unless the layout formats it.
- Charts take no candlesticks, indicators, drawings or trading axis, and nothing exports Excel files.

### Added

- `SearchInput`, `FilterChip`, `RelativeTime`, and sorting and row selection in `Table`.
- `apiEvents`, which reads an API's server-sent events with the user's token and the same errors as every other call.
- `open` and `onOpenChange` on `CommandPalette`; `tone` and `link` on `StatCard`.
- The named props types of 22 components, such as `ButtonProps` and `AmountInputProps`.
- `@basis/ui/editor`, with `CodeEditor`, `DiffEditor` and `MarkdownPreview`.

### Fixed

- A chart's time axis has labels every 2, 3, 4, 6 and 12 hours, so a trading day has several where it had one or none,
  and an axis of years reads 2020, not 2,020. The axis reads in the zone its column's format names, as cells and tooltips
  do, where it was always New York's.
- A reload repaints only the cells whose values changed, where it repainted the whole grid.
- A chart of a page's own `rows` takes new columns while it shows, as when `data ?? []` gets its data, and reads ISO
  timestamps as times.
- One slow response no longer holds up other datasets, and an engine that fails to download is tried again.
- `onSelect` gives null once the selected group or dot leaves the data, and selected rows move with a reload.
- A grid's rows, a heatmap's labels and a chart's lines can be read in Windows' high contrast.
- A large CSV export no longer holds up scrolling, and grouping a million rows by a date or a whole number is quicker.
- `Markdown` sends no request for an image it blocks, keeps an image from `loadImage` when the page renders again, and
  colours its code. An empty `linkProtocols` allows no scheme, where it allowed every one.
- The editor opens in an installed app, where it failed on `use-sync-external-store`, and shows its text when Monaco
  can't be downloaded.
- `windowsSignIn` keeps a valid token when renewing it early fails.
- A connection lost partway through a response is a network failure, so a query retries it and a mutation warns that
  the request may have been received.
- An error toast stays until it is closed, however it was raised, and `toastUndo` closes when it commits.
- `CommandPalette` shows every match `searchEntities` returns and can find every command, not only the first 100.
- `AmountInput` accepts the rate it shows, `DatePicker` keeps its `defaultValue`, and a disabled `Combobox` cannot be
  edited.
- `TypedConfirmDialog` stays open while its action runs, and a disabled button shows its reason on hover.
- `vp dev` serves a linked `@basis/ui` as last built, not as first bundled.

## 0.1.0 - 2026-11-13

The first release. Its notes are in git: `git show pre-simplify:packages/ui/CHANGELOG.md`.
