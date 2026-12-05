# Agent trials

basis-ui's apps are written by agents, so the framework is tested the way it is used: an agent is given a task in a
fresh app and left to finish it, and what it did is read afterwards. This page records the two rounds run in phase 9,
what they found, and what changed because of them. The harness is `packages/eval`; its README says how to run a round.

## Method

A trial is one agent on one task. The harness packs the checkout's `@basis/ui`, `@basis/parallax` and `@basis/create`,
makes an app from them as a developer would, and lays a small fixed-income API over it: trades, bonds, positions and
desks, with fixtures and three pages. Each trial copies that app, gives the agent the task as a desk user would write
it, and runs Claude Code headless in the app with the app's own `AGENTS.md` and skills, no web access, and at most 150
turns and 30 minutes. The agent sees only what an app's author sees: the installed packages and their docs.

A trial is graded twice. `vp run verify` must pass in the app the agent left. Then a hidden check runs: tests the agent
never saw, which drive the page as a user does. Each check is proved both ways before a round: it fails on the
untouched app and passes on a reference solution, and the reference passes `vp run verify`.

The grade also reads the transcript: turns, cost, each `vp run verify` and what failed in it, every read of the
library's built files, every lookup, and the obsolete React idioms in the diff. A second agent then reads the
transcripts for what cost turns and why. The numbers below come from those scripts; the judgments come from that
reading and are marked as such.

Twelve tasks:

| Task             | What it asks for                                                                |
| ---------------- | ------------------------------------------------------------------------------- |
| `trades-table`   | A list page: a table from the API, with filters                                 |
| `book-trade`     | A form that writes through the API                                              |
| `bond-page`      | A detail page reached by a link, numbers in the desks' formats                  |
| `positions-grid` | The parallax grid on an Arrow dataset                                           |
| `change-page`    | A change to an existing page                                                    |
| `api-change`     | A move to a new API version                                                     |
| `cancel-trades`  | Multi-select, a confirmation, and partial failure                               |
| `amend-trade`    | An edit form: 32nds, a time, an entity search, and the API's 422 and 409        |
| `import-trades`  | A file import: parse, show each row's problems, write the good rows, report     |
| `fix-blotter`    | Planted defects, from a desk user's report, fixed and tested                    |
| `desk-risk`      | An underspecified request: the agent decides the page, its layout and its drill |
| `api-v2`         | A breaking API release across several pages, and one new behaviour, paging      |

The first six ran in round 1. The second six were written after it, to be harder: round 1's tasks were all passed.

## Round 1

18 trials: the first six tasks, once each, with Haiku 5.5, Sonnet 5.5 and Opus 5.5, on commit `d764700`.

| Model  | Passed both | Turns | Cost  | Minutes |
| ------ | ----------- | ----- | ----- | ------- |
| Haiku  | 6 of 6      | 159   | $0.14 | 12.0    |
| Sonnet | 6 of 6      | 101   | $2.00 | 12.0    |
| Opus   | 6 of 6      | 156   | $4.05 | 13.4    |

Every trial passed, so the round measured friction, not failure. 24 of the 52 `vp run verify` runs failed on the way,
and the transcripts say on what:

- **Icons.** No way to find an icon's name: 19 greps of the built library in 8 trials.
- **The dev server.** `vp run shot` needed a `vp dev` the agent started and stopped itself: 27 starts in 13 trials, and
  10 `pkill`s, some of which matched the agent's own shell.
- **Formatting.** `verify` failed on unformatted files in 9 runs.
- **The budget.** It did not weigh the page a user opens, and a filter's options imported in `routes.ts` pushed `/`
  over it.
- **Scaffolds.** Each of the 9 trials that used `vp run new` rewrote what it wrote: a table test that failed as written,
  "Cusip" for CUSIP, a placeholder fixture beside a real one, a hand-styled list where the library has a component.
- **Docs.** `vp run docs` cut descriptions at about 60 characters, and had no view of the app's API, so `openapi.json`
  was parsed by hand 35 times.
- **A first test run that failed for no reason of the agent's**, in 2 trials: Vite found a dependency late, reloaded,
  and the page met two copies of React.
- **Types.** The grid's layout callback, and a form the API had refused that could not be sent again.

The models differed in how they worked more than in what they finished. Sonnet batched its commands and formatted
before verifying, and was the cheapest per pass. Haiku read the most library internals, skipped budgets and wrote the
weakest tests. Opus wrote the most thorough tests and built more helpers than a task needed.

### What changed after round 1

Roadmap items 9.15 to 9.18 hold the detail. In short: `vp run docs icons`, whole descriptions, a search across props,
README, icons and operations, and `vp run docs api`; `verify` formats files itself; `shot` starts and stops its own
server, and `vp run dev-stop` stops one by its record; the budget weighs each route signed in, on its fixtures, names
what grew, and gives a new route's line to add; the scaffolds write what the agents rewrote; the test preset
pre-bundles what the app's modules import, so a first run does not reload; a refused form can be sent again; the
grid's layout callback is typed; `signed` on numeric columns; `TextLink`.

## Round 2

72 trials: all twelve tasks, twice each, with the same three models, on commit `ad2f44f`, with the changes above and
the ban on obsolete React idioms in place.

| Model  | `verify` passed | Check passed, first grading | Turns | Cost   | Minutes |
| ------ | --------------- | --------------------------- | ----- | ------ | ------- |
| Haiku  | 24 of 24        | 21 of 24                    | 721   | $1.55  | 66.5    |
| Sonnet | 24 of 24        | 20 of 24                    | 421   | $9.85  | 53.4    |
| Opus   | 24 of 24        | 21 of 24                    | 727   | $23.25 | 79.0    |

"First grading" is the grading with the hidden checks as they were when the round ran. The checks were then
corrected, as the next sections say. The corrected checks were run once on the ten failed trials, and eight pass:
Haiku 22 of 24, Sonnet 24, Opus 24. The other 62 trials were not graded again, so the table holds the first grading.

### Did round 1's changes work?

On the six tasks both rounds ran, like for like (18 trials against 36):

| Measure                                    | Round 1  | Round 2     |
| ------------------------------------------ | -------- | ----------- |
| Turns a trial                              | 23.1     | 19.9        |
| Cost a trial                               | $0.34    | $0.27       |
| Failing `verify` runs a trial              | 1.33     | 0.81        |
| The same, without a new route's budget     | 1.22     | 0.47        |
| Format failures                            | 9        | 0           |
| `vp dev` starts, `pkill`s                  | 27, 10   | 0, 0        |
| Icon greps of the library                  | 19       | 0           |
| Reads of the library's built files a trial | 2.6      | 0.8         |
| First test runs that failed on a reload    | 2 trials | 0           |
| Scaffolded tests the agent rewrote         | 9 of 9   | none failed |

Scaffolded tables, pages and the booking form kept 62 to 100% of their lines. `vp run docs icons` was called 37 times
in 25 trials. What was reduced, not removed: Haiku still parsed `openapi.json` by hand in 19 of its 24 trials before it
found `vp run docs api`.

### The ten failed checks

All 72 trials passed `vp run verify`. Ten failed their hidden check, and the reading of each found that most of the
fault was not the agent's:

| Trials                                | What happened                                                                                                    | Verdict                        |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `amend-trade`: Haiku, Sonnet ×2, Opus | The check looked for the exact sentence of its own mock's 409. The task says only "say so".                      | The check                      |
| `book-trade`: Sonnet                  | The agent used the security search the library recommends; the check never answered the search.                  | The check                      |
| `import-trades`: Opus ×2              | The agent read the desks from the API; the check never answered `GET /desks`.                                    | The check                      |
| `desk-risk`: Sonnet                   | The check read a 1,000-row canvas grid cell by cell before the table that held the figures, and ran out of time. | The check                      |
| `desk-risk`: Haiku                    | Its pivot opened collapsed, so the figures were not shown, and it misread its own screenshot.                    | The agent, helped by a default |
| `desk-risk`: Haiku                    | Its drill showed no rows: a pivot whose measure had a title could not drill.                                     | The library                    |

A check that fails right work measures nothing, so the checks were corrected in item 9.21: the 409 is looked for by
what the task asks, not the mock's sentence; a `GET` the check does not answer falls back to the app's fixtures; a
search is answered; `desk-risk` reads a table of the figures before a grid, and is proved on a pivot that drills on a
double click; a prefetch of the next page is not counted as a request too many. `prove` now holds each check to
passing on such variants of a right answer as well as on the reference. On the ten failed trials the corrected
checks pass eight and fail Haiku's two, rightly for what a user would see. The whole round was not graded again;
`packages/eval/README.md` says how.

### What cost turns in the harder tasks

- **Lint** was in 77 of the 86 failing `verify` runs of the six new tasks. `max-statements` alone failed 37 runs,
  mostly in test files, and several stock rules end in a URL an agent cannot open.
- **A name the docs gave and the lint refused.** Seven places said to name a browser test `*.browser.test.tsx`; the
  lint refuses a `.tsx` file without JSX. All 12 parallax trials hit it.
- **A refusal that is not a 422.** `ErrorAlert`'s only action was "Try again", so five of six `amend-trade` agents
  built their own alert for the 409.
- **Paging from the server.** All six `api-v2` trials built it by hand, in 5 to 16 tool calls; two kept the page out
  of the address.
- **Writes one at a time.** Five of six `import-trades` trials wrote a sequential helper after `no-await-in-loop`; one
  sent every request at once.
- **An edit form.** All four scaffolds of the amendment form were rewritten: the scaffold wrote an empty form, not one
  that opens on the trade.
- **What a test must query.** Ten trials read the built `fetch.d.mts` for `ApiError`'s fields, and seven read component
  files for the names of a table's checkboxes and row menu.
- **Driving the page.** `shot` had no double click and no file upload: 41 tool calls of hand-written Playwright across
  three `import-trades` trials, about 55 in `desk-risk`.
- **FilterBar's weight.** Every `change-page` trial went over its route's budget by adding a filter bar, about 40 kB.

### What the smaller models trip on

The firm's agents will mostly be Opus-class, so the smaller models are here for what their stumbles show.

| Round 2, 24 trials each                     | Haiku       | Sonnet      | Opus        |
| ------------------------------------------- | ----------- | ----------- | ----------- |
| Turns a trial, first six tasks / second six | 24.2 / 35.9 | 13.6 / 21.5 | 22.1 / 38.5 |
| Failing `verify` runs                       | 40          | 35          | 40          |
| Reads of the library's built files          | 83          | 34          | 57          |
| Hand-parsing of `openapi.json`              | 42          | 18          | 13          |
| Trials with no screenshot                   | 5           | 0           | 0           |

- **Haiku** reads the library for names and shapes the docs omit, parses the API document before it reads the docs,
  and takes three to five lint rounds on a hard task. It skips steps nothing enforces: screenshots in 5 trials, the
  axe output in 4. Its weak work passes: help text copied from the API ("as a fraction: 0.0425") left on a 32nds
  field, the page kept out of the address, every row booked at once. Each of these is something a check, a default or
  the docs can carry in place of the model's care, and each became a change below.
- **Sonnet** is again the cheapest per pass: it writes and verifies in one call and rarely repeats a failure. All four
  of its failed checks were the checks' faults, and its choices were the careful ones (a security search, a table of
  figures beside the grid).
- **Opus** skipped nothing and wrote the strongest tests (one asserts that no search under two characters was sent).
  It loses turns on polish: column widths tuned from screenshots, types for its own test helpers.

Tests were better than round 1's: every positions test asserts a total, and every form test asserts the request body.
No `desk-risk` trial tested its drill.

## Obsolete React, and `useEffect`

A probe before round 2 showed that the app lint caught class components, a state set in an effect and index keys, and
let through `forwardRef`, `memo`, `useMemo`, `useCallback`, `useContext`, `<Context.Provider>` and the default React
import. Item 9.14 bans those in app code, each with an `ERROR` line that names its React 19 replacement; the library
itself is exempt. The grade counts each idiom in what an agent wrote.

| Idiom, in what the agents left                               | Round 1, 18 trials | Round 2, 72 trials   |
| ------------------------------------------------------------ | ------------------ | -------------------- |
| `forwardRef`, `memo`, `useMemo`, `useCallback`, `useContext` | 0                  | 0                    |
| `<Context.Provider>`, default React import, class component  | 0                  | 0                    |
| Array index as `key`                                         | 0                  | 0                    |
| `useEffect` in a page                                        | 0                  | 1, in one Opus trial |
| `useEffect` elsewhere in `src/`                              | 0                  | 0                    |

Round 1 ran before the ban and had none, so the agents do not reach for these idioms unprompted in this framework. In
round 2 the ban fired twice, on a `useMemo` each time, and the agent removed it on its next run.

The one `useEffect` prefetched the next page of trades once the current page's total was known. It is a real side
effect, not derived state, and a rule that kept effects to `src/hooks/` would have moved it, not removed it; what
removes it is a paging pattern that prefetches without one. On this evidence, one effect in 90 trials, a
`useEffect` rule is not needed. The count stays in the report, so a later round can say otherwise.

## What changed after round 2

Roadmap items 9.19 to 9.26 hold the detail. Each change answers a count above:

- **Lint an agent can act on** (9.22). `max-statements` is off in tests. Fourteen stock rules and the `no-unsafe-*`
  family end in the framework's own fix line in place of a URL. A browser test may be named `*.browser.test.tsx`
  without JSX, and the docs name it `*.browser.test.ts`. The app's `AGENTS.md` names the lookups first.
- **When the API says no** (9.23). `ErrorAlert` takes an `action`, `isApiError(error, status)` narrows by status, and
  the README and gallery show a stale version's 409. `eachLimited` sends writes one at a time and gives each row's
  result, and the `no-await-in-loop` line names it. Identifier schemas for CUSIP, ISIN and SEDOL.
- **Pages from the server** (9.24). `pageSearchSchema`, `usePageSearch` and `DataTable`'s `serverPages` keep the page
  in the address and prefetch the next one without an effect. FilterBar loads its range controls only when a filter
  uses one: 13.6 kB less on a route with none.
- **What a test needs to know** (9.25). `vp run docs` prints a class's fields and each component's controls by role
  and name, held to what it renders by a test. `shot` takes `dblclick:` and `upload:`. `vp run fixtures show` sums,
  groups and lists a fixture.
- **Scaffolds for an edit** (9.26). `vp run new form` on an operation that changes a record writes a form that opens
  on it and keeps its version. API descriptions are no longer copied into help text. A pivot's settings panel has a
  name a test can find, and the docs say a pivot opens collapsed.
- **Leftovers** (9.19, 9.20). A `TextLink` section in the gallery, a toast's role, and parallax's one-line layout
  errors, Enter to drill, and an `ERROR` for a grid with no stylesheet.
- **A fault the trials exposed.** A pivot whose measure had a title could not drill: the flat view kept the measure's
  title, which names no column there, and showed no rows. It failed one Haiku trial, and one Opus trial worked round
  it by hand. It is fixed, with a test.

No third round was run, so these changes are tested by the library's suites and not yet by agents. The next round
should run the six harder tasks first: they are where the counts above came from.

## Limits

- Two runs of a pair is small: one failure either way between models is noise. The friction counts, summed over a
  round, are the steadier measure.
- The tasks are one API and one starting app. A habit the starting app teaches, good or bad, is in every trial.
- The agents are one harness, Claude Code, at three sizes. Other agents may stumble elsewhere.
- A hidden check is a second implementation of the task's meaning, and round 2 showed it can be wrong more often than
  the agents. Each check is proved on a reference, which shows that one right answer passes, not that every one does.
- Passing says the page works and the app's checks hold. It does not say the page is what a desk would want; the
  screenshots were read by the grading agent, not by a user.
