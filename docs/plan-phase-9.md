# Plan: work scope and agent readiness (Phase 9)

This plan narrows basis-ui to the firm's desktop apps, fixes what a review of the code found, and measures how well
agents build on it. It comes from four read-only reviews of the repo on 2026-12-04 (components and accessibility;
performance, bundle and theme; types and simplification; tests) and from the maintainer's decisions of that day. It is
written for an agent that has not seen those reviews: everything a step needs is here or in the files it names. The
page is deleted when the phase closes, as Phase 7's plan was, and [the roadmap](roadmap.md) keeps the summary.

## Decisions

The maintainer decided on 2026-12-04:

- **basis-ui is for the firm's work and nothing else.** The firm trades fixed income, with other asset classes
  possible later. Its users sit at Citrix desktops, in Chrome and Edge. There is no phone, no touch screen, no Safari
  and no WebKit to support, test or review for.
- **What was built for a personal picture-led app leaves the library**: the picture components, the phone's layout,
  the swipes, and the `gallery` theme with its serif. This reverses the decisions of 2026-11-28 ("Pictures as well as
  data") and 2026-11-29 ("A phone's layout") on the design page. The commit before the removal is tagged
  `pre-work-scope`, and the app that used them stays on the packages packed from that commit.
- **Board and the Workbench family stay.** They came from work-bound tools, and a dense operations page uses them.
- **Agents are measured, not guessed at.** Trials run with three sizes of model. The firm will mostly use the largest,
  but what a smaller model trips on shows where the framework is hard to work in.
- **Few screenshots.** No step records or compares screenshots; step 9.13 does it once.

## Working rules

Every step follows these. They add to `AGENTS.md`, which still holds.

- **A worktree and a branch for each step**, named after it: `git -C ~/dev/basis-ui worktree add
  ~/dev/basis-ui-worktrees/9.4-board -b 9.4-board main`. Commit there. Never commit in, build in or switch the main
  checkout at `~/dev/basis-ui`, never push, and touch no other folder of `~/dev`, `~/dev/basis-ui-dist` least of all:
  other apps install from it.
- **Setup**, once in the worktree: `export PATH="$HOME/.local/share/vite-plus/bin:$PATH"`, `vp install`, then
  `vp run @basis/ui#build`, and again after every change to `@basis/ui` before a gallery test, which reads the build.
- **This machine runs out of memory.** Run a build, a browser test or anything that starts Chromium through the
  host's gate: `~/.cache/basis-agents/bin/heavy --min-free 3 --mem 4G -- COMMAND`. It lets one heavy command run at a
  time across every agent, so keep each short: run the test files the change touches, with `--maxWorkers=1`, never a
  whole suite, since step 9.13 runs them all. `vp check` is light and runs without the gate. No Docker, no
  `shots`, no end-to-end suite. Rust builds with `CARGO_BUILD_JOBS=1`, and only step 9.9 needs one.
- **Never `pkill -f` or `pgrep -f`**, which match the agent's own command line: stop a process by its PID. Stop every
  `vp dev` and browser you start.
- **A change comes with its test**, written so that it fails without the change: by role and accessible name, never by
  class. A test that needs layout, focus or real key events is a gallery or `*.browser.test.tsx` test; pure logic is
  a test in `packages/ui/tests`.
- **The docs change in the same commit**: the design's page for the area, under `docs/design/`, where a decision
  changes, with its entry in `docs/decisions.md`, `packages/ui/README.md` where an app's author reads of it,
  `CHANGELOG.md`'s Unreleased with "What to do:" where an app must change, and the catalogue,
  `vp run @basis/ui#catalogue`. Mark the step "Built on DATE" in the roadmap, with what it left undone.
- **Done means** `vp check` passes, the tests the step touched pass, and the step's branch holds its commits on top of
  `main`. Report what was built, what was left and why, and every command that failed and was not fixed.
- **Stay inside the step.** A defect found outside it goes in the report, not in the diff.

## Order

Steps 9.1, 9.2 and 9.11's harness start together. The rest wait for 9.1 to merge, since it touches the shell, the
theme and the docs they edit. 9.7 follows 9.6, 9.12 follows every code step, and 9.13 is last.

| Step | What                                    | Files it owns                                                            |
| ---- | --------------------------------------- | ------------------------------------------------------------------------ |
| 9.1  | The work scope                          | the picture, phone and swipe components, `gallery` theme, shell and page |
| 9.2  | Checks an agent can trust               | `src/testing`, `src/fixtures`, `src/preset/verify*`, gallery tasks       |
| 9.3  | Keyboard and screen reader in the shell | sidebar, app shell, shortcuts, master-detail, tree, step buttons         |
| 9.4  | Board                                   | `board*` and its tests                                                   |
| 9.5  | Data components                         | filter bar, file import, data table, entity picker, saved views          |
| 9.6  | Types an agent cannot get wrong         | form fields, value wrappers, filter rows, securities, option bags        |
| 9.7  | New inputs and form bindings            | new files, `form-fields*`                                                |
| 9.8  | Theme and CSS                           | `src/theme`, `src/styles`, typography, card and stat titles              |
| 9.9  | Parallax's React layer                  | `packages/parallax/src` and its unit and browser tests                   |
| 9.10 | Preset and test structure               | `src/preset` but `verify*`, `format.test.ts`, the render matrix          |
| 9.11 | Agent trials                            | `packages/eval`, then error messages, skills and docs                    |
| 9.12 | Docs an agent can afford to read        | `docs/`, `AGENTS.md`                                                     |
| 9.13 | Integration                             | everything, once                                                         |

## 9.1 The work scope

Remove what only a picture-led or phone app uses, and say so in the docs.

- **Pictures.** `Picture`, `PictureCard`, `PictureWall`, `Lightbox`, `Swatch`, their helper files, gallery pages and
  tests, `variant="overlay"` on controls, and the README's and catalogue's entries.
- **The phone.** `phone-nav.tsx`, `phone-tabs.ts`, `use-swipe.ts`, `swipe-gesture.ts`, `AppShell`'s `phoneTabs` and
  everything in `app-shell.tsx` and `page.tsx` that exists for it (`ShellPage`'s `phone`, `stickyTop`, the bar's
  state, `fillsOnPhone`, the `max-md:in-data-[phone=tabs]` classes, `--gutter` and `--sticky-top` if nothing else
  reads them), the safe-area utilities in `styles.css`, `pb-safe-4` in `drawer.tsx`, the coarse-pointer rules that
  exist for touch, and `phone-tabs.test.tsx`. The sidebar's sheet below `md` stays: a narrow desktop window reaches it.
- **The `gallery` theme** and Source Serif 4: the theme's file, its fonts and licence, its rules in `theme.css`
  (regenerate with `vp run @basis/ui#theme`), its name in `theme-names.ts`, its screenshot baseline, and every test
  that names it. Three themes remain.
- **Display type.** `TypographyDisplay` and the type steps past `text-2xl` go if nothing that stays uses them.
  `TypographyEyebrow` stays if `Page` or `SectionHeader` use it. `data-default-preferences` stays: it is small, and an
  app for a desk can open in `desk`.
- **Docs.** The design page loses "Pictures as well as data" and "A phone's layout" and gains the decisions above
  under "The problem" and "Decided against" (a phone's layout, picture components, touch). The roadmap's 8.5 and the
  picture step say they were removed in 9.1. `CHANGELOG.md`'s Unreleased drops the entries for what never shipped.
  `AGENTS.md` says the scope in one line.
- **Done when** a search of `packages/` for `phoneTabs`, `useSwipe`, `PictureWall`, `Lightbox`, `Swatch`, `safe-`
  utilities and `gallery` as a theme finds nothing but the changelog's history and this plan, `vp check` passes, and
  the unit tests and the gallery tests of the shell, page, sidebar, typography and theme pass.

## 9.2 Checks an agent can trust

An app's tests are its review. Today they pass pages they should not, and nothing records what a check costs.

- **`checkRoutes` fails where it skipped.** A route with a parameter and no sample is a failing test whose `ERROR`
  line says how to give it one (`params`, or a fixture), not `test.skip`
  (`packages/ui/src/testing/check-routes.ts:178`). An app may opt a route out by name, with a reason, in
  `checkRoutes`' options.
- **A request answered by a generated handler is reported.** `handlers.ts:205` returns `source: "generated"` and
  `page-report.ts` records only events with a problem. A route test fails on one, with the fixture command that fixes
  it (`vp run fixtures new OPERATION`), since generated data is random and proves nothing about the page.
- **A fixture nothing asked for is listed**, as a warning line in the route tests' output.
- **`mockApi` records requests and refuses the unhandled.** Add a `requests` log (method, path, query, body) and make a
  request with no handler an error in the test, so "the button sends X" is one assertion. Replace the example app's
  hand-rolled recorder (`packages/example/src/pages/settlement.browser.test.ts:52-67`) with it.
- **Fixture mode matches a request's body when a fixture asks.** A fixture may carry `request.body_match`, a partial
  JSON object every key of which must equal the request's; fixtures without it match as today. The showcase's booking
  page then shows a booked trade as well as the desk's 422. Update the fixture JSON Schema
  (`vp run @basis/ui#fixture-schema`), `vp run fixtures check`, the README and `packages/showcase/BUILDING.md`.
- **`vp run verify` keeps a log.** Each run appends one JSON line for each failure to `.git/basis-verify-log.jsonl`
  (the app's git folder, never committed): the time, the stage, the rule, the file and line, and the message. `vp run
  verify --log` prints a summary: each rule, how many runs it failed in, and how many runs passed. `vp run review`
  adds the count of failing runs before the passing one. Writing the log never fails a run.
- **The gallery's tests build what they test.** `packages/gallery/vite.config.ts`'s `test` and `test-node` tasks
  depend on `@basis/ui#build`, or a setup check fails with an `ERROR` line when `dist` is older than `src`.
- **Done when** each has a test that fails without it, the template's and the example's and the showcase's route
  tests pass under the stricter `checkRoutes` (fix their fixtures, not the check), and the README's testing section
  says what a route test proves and what it does not.

## 9.3 Keyboard and screen reader in the shell

axe runs on every gallery section and sees none of these.

- **A collapsed sidebar leaves the tab order.** `sidebar.tsx:158` only translates the panel off screen. Set `inert` on
  the container while `state === "collapsed"` and `collapsible === "offcanvas"`.
- **A skip link and a route change that is heard.** `AppShell` gets "Skip to content" as its first focusable element,
  and on a change of pathname moves focus to the page's heading (`tabIndex={-1}`) and speaks its title in a polite
  region. Focus must not move on the first render or on a change of search parameters alone.
- **`MasterDetailList` is one tab stop** (`master-detail.tsx:228`): a roving tabindex, 0 on the current item or else
  the first.
- **`Tree` says where a row sits** (`tree-row.tsx:42`): `aria-posinset` and `aria-setsize` among its parent's
  children, computed in `visibleRows`.
- **A step button never disables itself under the user.** The month steps (`date-grid.tsx:122`,
  `month-picker.tsx:71,85`), the table's page steps (`data-table-pagination.tsx:52,62`) and `file-import.tsx:121`
  pass Base UI's `focusableWhenDisabled`.
- **A shortcut declared inside a dialog or sheet runs there.** `shortcuts-context.ts:87` refuses every shortcut while
  any modal is open. One registered by a component inside the topmost open dialog runs; the others still wait.
- **A plain key typed in a field is tested**: an `Input`, a `Textarea` and a contenteditable element, each typed
  into, with the shortcut's spy not called (`shortcuts-context.ts:78`).
- **Not in this step:** a preference that turns single-key shortcuts off (WCAG 2.1.4). It changes the preferences
  cookie's format, which apps share; it is the maintainer's to decide.

## 9.4 Board

The weakest component in all four reviews.

- **One tab stop.** Each card's menu trigger is a tab stop of its own (`board-move-menu.tsx:71`), so a board of 200
  cards has 200. Open the menu from the focused card with a key, with a trigger that leaves the tab order unless its
  card holds the focus.
- **One menu for the board**, anchored to the card that opened it, as `data-table-menu.tsx` does for a table, where a
  trigger for each row cost more than the rows.
- **A move keeps the focus and is heard.** After a move by the menu or the keys, focus the card in its new cell, and
  say "Moved NAME to COLUMN" in a polite status line.
- **A key or a drag re-renders one card, not all.** `board.tsx:84` builds a context that refers to itself, so the
  React Compiler leaves it unmemoised and every card renders again on each arrow key and each cell crossed. Split a
  stable context of callbacks from each card's own `focused`, `selected` and `dragging`, and memoise the card.
- **Ids are typed.** `Board` takes `TColumn extends string`, inferred from `columns`, for `BoardItem.column` and
  `BoardMove`, so `column: "dong"` does not compile and `onMove` gives the app its own union.
- **Its contract is tested.** `tests/board-model.test.ts` for `moveFocus` and `cellsOf` (Home, End, every arrow,
  empty cells skipped, an item whose column is absent), and gallery tests that render `<Board>` itself with spies:
  `canMove` refusing a drop and thinning the menu, a board without `onMove`, Enter and a double click calling
  `onOpen`, focus after a move, and one tab stop counting the triggers.
- **Add a 300-card case** to the gallery's `main-thread.test.tsx` for an arrow key and a drag over a cell, under the
  budget DataTable is held to.

## 9.5 Data components

- **`FilterBar` keeps the focus** when a chip or "Clear all" removes the pressed button (`filter-bar.tsx:70-85,174`):
  to the next chip's button, else "Clear all", else the cleared filter's control. It takes an optional `resultCount`
  and speaks it in a `role="status"` line.
- **`FileImport` keeps one wrapper across its stages** (`file-import.tsx:231-262`), focuses the summary on entering
  the preview and "Choose a file" on returning, and makes the summary a status line. It loads the workbook reader
  with `import()` only when a workbook is chosen (`file-import-read.ts:10`).
- **`DataTable` says what changed.** The rows text ("Rows 26 to 50 of 120") is a `role="status"` line, shown for an
  unpaged table too. The scroll container gets a scroll padding of the header's height, so a focused row is never
  under the sticky head.
- **`DataTable` ids are typed.** `TColumnId extends string`, inferred from `columns`, for `DataTableSort.id`,
  `defaultSorting` and `hiddenColumns` (`data-table-columns.ts:20,70`, `data-table-control.ts:17-31`).
- **`DataTable` takes bulk actions.** A toolbar slot, `selectionActions`, a function of the selected rows that
  returns the buttons shown while any row is selected.
- **`EntityPicker` says how many** results arrived (`entity-picker-content.tsx:41`).
- **Tests the review found missing:** SavedViews' rename, "open by default", and a `put` or `remove` that rejects;
  DataTable's error above rows it still holds; FileImport's "Choose another file".

## 9.6 Types an agent cannot get wrong

Nobody reads an app's code, so a wrong value should not compile.

- **A form field takes only a field that holds what it writes.** `holdText` and its siblings cast to `TValue`
  (`form-field-parts.ts:48-55`, `form-fields.tsx:65,124-149`), so `FormTextField` compiles on a `"Buy" | "Sell"` field
  and `FormAmountField` on a `z.number()` one. Type what the control writes, so the parameter's contravariance refuses
  them, and remove both `oxlint-disable` comments. Add type tests (`expectTypeOf`, `@ts-expect-error` in a test file).
- **A value keeps its type through the wrappers.** `RadioGroup`, `Tabs`, `Slider`, `ToggleGroup` and the dropdown and
  context menus' radio groups take a `TValue` parameter as `Select` does (`radio-group.tsx:35`, `tabs.tsx:35`,
  `slider.tsx:41`, `toggle-group.tsx:58`, `dropdown-menu.tsx:222`, `context-menu.tsx:152`). Remove the workarounds in
  `user-menu.tsx:87` and `saved-views.tsx:56`.
- **A filter's cell matches its kind** (`filter-rows.ts:21`): a number for `numberRange`, a date or ISO string for
  `dateRange`, a string or strings for the rest.
- **A security's brand reaches the app.** `isCusip`, `isIsin` and `isSedol` are type guards
  (`securities/identifiers.ts:197`), and `SecurityPicker` takes `TKind`, so `kinds={["cusip"]}` hands `search` a CUSIP.
- **Option bags take `undefined`.** The 26 optional properties in `dates/`, `numbers/`, `format/` and `utils/` gain
  `| undefined`, as the components' props have, so passing a prop through compiles under `exactOptionalPropertyTypes`.
- **A form's submit is one helper.** It takes the Zod schema and the send function and returns TanStack Form's
  `onSubmitAsync`: it parses once, names the fields from the schema, and places a 422's errors on them. Both apps
  drop their `fieldNames` lists and `failureOf` helpers (`example/src/pages/settlement.tsx:44-58`,
  `showcase/src/pages/book-trade.tsx:33-42`).
- **One controlled-state hook.** `useControlled` (`field-state.ts:21`) replaces `useControllable`
  (`data-table-control.ts:71`) and the two written by hand (`multi-select.tsx:166`, `tree.tsx:172`).
- **Not in this step:** `Money`'s `currency` as a union. The list is basis's to publish.

## 9.7 New inputs and form bindings

Needs 9.6.

- **`Price32Input`**: a Treasury price typed in 32nds (`99-16`, `99-16+`, `99-162`), on `parseThirtySeconds`
  (`numbers/thirty-seconds.ts:125`), echoing the decimal under the field as `AmountInput` echoes a rate.
- **`TimeInput`**: a time of day in New York time, typed as `9:30`, `0930` or `14:05`, giving a `Temporal.PlainTime`,
  with `min` and `max`. No library and no native picker.
- **Form bindings for every control**: `FormTextareaField`, `FormRadioField`, `FormToggleField`, `FormEntityField`,
  `FormMultiSelectField`, `FormDateRangeField`, `FormMonthField`, `FormPrice32Field` and `FormTimeField`, each typed
  as 9.6 types the others. `MultiSelect` opens its props to `aria-invalid`, `aria-describedby`, `name` and `onBlur`.
  `MonthPicker` and `TreeSelect` give `null` and a clear control.
- Each gets a gallery section, tests, a catalogue entry and a README line, as `CONTRIBUTING.md` says.

## 9.8 Theme and CSS

- **A row is whole device pixels at the firm's scalings.** `desk`'s compact row is 26 px, 32.5 device pixels at
  125 %, so the grid's scroll copy is refused and each row scrolled repaints the canvas
  (`parallax/src/grid/paint/scroll.ts:53`). Make it 24 or 28, and add a `checkTheme` rule: every `md` control height,
  which a grid's row takes, is a multiple of 4 in both densities, failing with the nearest value that passes.
- **Headings take the theme's tracking and weight.** Remove `tracking-tight` from the typography classes
  (`typography.ts:48,70,92,114,137` and the other four places), use `font-(--font-weight-heading)` for card and stat
  titles (`card.tsx:74`, `stat-card.tsx:233`, `section-header.tsx:62`), and add `tracking-*` to
  `basis/theme-classes`' refusals in app code.
- **An app's CSS holds what it uses.** `styles.css:8` has Tailwind scan all of `dist`, so an app of six components
  ships about 26 KB of CSS, gzipped, against a budget of 30. First narrow the scan to `dist/components` and
  `dist/shell` and measure `packages/consumer`'s CSS before and after with one build. If more is worth it, have the
  preset write the `@source` lines for the modules the app reaches. Record the figures in the design page.
- **One file for Inter.** The tabular face for canvases loads a second Latin file
  (`theme/css.ts:15-18,48`). Point it at the optical-size file, check a canvas draws the same digits, and have the
  preset's head script preload it.
- **Not in this step:** a theme's own typefaces as an input. It waits for the firm's brand guidelines.

## 9.9 Parallax's React layer

TypeScript only. Its unit and browser tests need the wasm build; follow `packages/parallax/CONTRIBUTING.md`.

- **The theme watcher hears only the theme.** `theme/page.ts:82-86` observes every attribute of `<html>` and `<body>`,
  and Base UI's scroll lock writes their `style` each time a dialog or menu opens, so every canvas reads its tokens
  again. Filter to `class`, `data-theme`, `data-density` and `data-motion`, and count only stylesheets among `<head>`'s
  children.
- **The grid's search waits for a pause.** `grid/toolbar.tsx:91` changes the layout on each key. Hold the text
  locally and send it 150 ms after typing stops.
- **A selection repaints the cells that changed.** `grid/paint/redraw.ts:79-93` marks every row of the old and new
  range stale. Put a cell's selected and focused state in its drawn key, as `rowMark` does (`cells.ts:39`), and
  shrink the stale rows to the old and new focus rows. Prove it with `drawStats().paintedPx` across one Shift+Down on
  a 30-row selection.
- **A line height the canvas can read.** `theme/basis.ts:57` multiplies a length by a length when a theme emits
  `--text-xs--line-height` as a length, which is invalid, and the canvas falls back. Have `@basis/ui`'s generator emit
  one form, with a `checkTheme` rule, or read it as a length here.
- **Canvas tokens follow the theme** where the default theme's drawn pixels do not change: the column line and the
  focused cell's ring from `--border`/`--edge` and `--ring` (`theme/tokens.ts:82-195`). Where the default would
  change, leave it and say so.
- **Tests that could not fail.** `tests/unit/chart-domains.test.ts:80` passes with no ticks: assert at least one
  where a finite value exists. `tests/browser/chart.test.tsx:244` is titled for the recorded zoom and never asserts
  it: capture `onLayoutChange`. Replace the three fixed rests that wait for a result with polling.

## 9.10 Preset and test structure

- **One argument parser** over `node:util`'s `parseArgs` for `verify`, `scaffold`, `fixture-new`, `shot`, `docs` and
  `upgrade`, keeping each task's usage line, so `--flag=value` means the same everywhere.
- **One `TaskError`** (`client.ts:24` repeats `task-error.ts`), one helper to find an installed package's
  `package.json` and version (nine sites), one `readOptional`, one recursive file listing.
- **One walker of `openapi.json`**: `operationsIn` (`api-operations.ts:121`), with `orval-options.ts`,
  `fixture-document.ts` and `review.ts` as filters over it.
- **`doctor` drops the branch that cannot run** (`doctor.ts:98-136`).
- **The library uses its own utilities**: `stableStringify` in `use-saved-views.ts:42`, `sleep` in
  `shell/outside-queries.ts:19`, and one trailing debounce for `filter-draft.ts:103`, `data-table-toolbar.tsx:157`
  and `entity-search.ts:38`. Small duplicates go: `changeText` (`stat-card.tsx:74`, `metric-strip.tsx:37`), the
  15-digit text (`workbook-cells.ts:69`, `amount-input.tsx:106`, `filter-text.ts:17`), the identifier tables
  (`security-picker-props.ts:33`, `securities/security-identifier.ts:20`).
- **The format oracle is 36 tests, not 5,427.** `tests/format.test.ts:136,176` compares each group's cases as one
  array of `input = text` lines, as `numbers-oracle.test.ts` does. The cases stay.
- **The render matrix runs once.** `gallery/src/render-matrix.test.tsx:95` renders 124 sections in four combinations
  with two 50 ms sleeps each. Run every combination only where a section reads the mode or density in JavaScript,
  flush with `act` rather than sleeping, and split by page so files run side by side. `density.test.tsx` shares the
  walk.
- **A loop's assertions run.** Assert a length before each loop over `.all()` or `layout.rows`
  (`combobox.test.tsx:132`, `master-detail.test.tsx:120`).

## 9.11 Agent trials

A harness anyone can run again, three models, then changes the results justify.

- **`packages/eval`**, a private package of Node scripts, linted as `packages/showcase-data` is.
  - `base` packs `@basis/ui` and `@basis/parallax` from the checkout into `~/.cache/basis-ui-evals/tarballs/COMMIT/`
    and makes a base app from `@basis/create`'s template on them, as `packages/create/scripts/prove.ts` does, with a
    small fixed-income API of its own: trades, positions and bonds, with fixtures, and an Arrow fixture of 1,000 rows.
  - A task is a folder: `task.md`, what a developer would ask in a few sentences; `setup/`, files laid over the base;
    `check/`, tests the agent never sees, copied in after it stops.
  - `trial --task ID --model MODEL` copies the base to `~/.cache/basis-ui-evals/trials/STAMP-TASK-MODEL/`, makes it a
    git repo, and runs `claude -p` there with the task as the prompt, `--output-format stream-json --verbose`, file
    and shell tools allowed and the web refused, a turn limit and a time limit, inside a systemd scope with a memory
    ceiling. It keeps the transcript.
  - `grade` runs `vp run verify --json` and the hidden checks, and writes `result.json`: passed or not for each;
    turns, tool calls, tokens, cost and time from the transcript; how many times verify ran and each rule it failed
    on, from the verify log of 9.2; whether the agent read the docs, used a skill, opened the library's source in
    `node_modules`, or tried to turn a check off.
  - `report` writes one Markdown table for a round and the rules and messages that cost the most runs.
- **Six tasks**, one for each kind of work: a table page with filters from an operation; a form that books a trade
  and places a 422 on its fields; a bond's page whose numbers must read exactly right (a coupon, a price in 32nds, a
  par amount, a date); a positions page on parallax's grid, grouped and totalled; a change to a page that exists; and
  an API whose document changed, pulled and repaired.
- **Round 1**: each task once with Haiku 5.5, Sonnet 5.5 and Opus 5.5, one trial at a time, on the library as 9.1 and
  9.2 leave it.
- **Changes.** Read every failure and every rule that cost a run. Change an error message, a skill, a doc page, a
  scaffold or a lint rule only where a trial shows the cost, and say which trial.
- **Round 2**: the tasks that failed or cost most, again, on the library as the phase leaves it.
- **The report** goes in `docs/evals.md`: the tables of both rounds, what changed between, and what the smaller
  models trip on that the largest does not.

## 9.12 Docs an agent can afford to read

Needs every code step.

- `docs/design.md` is 117 KB, and `AGENTS.md` tells an agent to read it before changing anything. Split it into one
  page for each area under `docs/design/` (toolchain, stack, components, theme, numbers, seeing the UI, parallax,
  consumers), each holding what is true now, and `docs/decisions.md`, the dated log of what was decided, when and why,
  with the step ids. `docs/design.md` stays as a short map of them, so links to it hold.
- `AGENTS.md` names the page to read for each area, and its opening paragraph becomes a list.
- Every link in the repo to a heading of the design page is repointed, and the docs check passes.

## 9.13 Integration

- Merge each step's branch into `main` in the order above, and resolve what overlaps.
- On `main`: `vp check`, `vp run -r build`, every package's tests, and Parallax's Rust checks if 9.9 touched what
  they cover.
- The gallery's screenshots and axe check once, in Docker: `vp run @basis/gallery#shots`. Where the difference is
  what a step meant (the typography's tracking, `desk`'s row height, the removed theme), record the baselines again
  with `--update` and look at three of them. Parallax's grid screenshots once, for 9.9.
- The roadmap gains Phase 9 with each step's "Built on" line, this page is deleted, and nothing is pushed: the
  maintainer pushes, and decides when `~/dev/basis-ui-dist` is packed again.

## Not in this phase

- A preference that turns single-key shortcuts off; `Money`'s currency union; a theme's own typefaces.
- Cutting the utilities no app calls yet (`chunk`, `keyBy`, tenors, settlement dates):
  [the design](design/numbers.md#utilities) ships them for apps, and a trading app will call them.
- Everything under ["Not yet verified"](design/facts.md#not-yet-verified) in the design, which needs the firm's
  desktops.
