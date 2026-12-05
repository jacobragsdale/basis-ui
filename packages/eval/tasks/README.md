# Tasks

Twelve tasks, each a folder here laid out as [the package's README](../README.md#tasks) says. The first six build a
page each and pass for every model tried so far. The second six are harder in a way real work is harder, one main way
each, and the check of each still tests only what a user sees and what the app sends the API.

| Task             | What it tests                                                                                                                                         | What its check asserts                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `trades-table`   | A list page: a table from the API with filters                                                                                                        | The page is in the sidebar; every trade shows under named columns, the face as dollars; a desk filter and a side filter each narrow the rows                                                                                                                                                                                                                                                                                                                         |
| `book-trade`     | A form that writes through the API                                                                                                                    | The page is in the sidebar; the ticket's body is what the trader typed, `5mm` and `4.25%` read as numbers; the API's 422 shows each error beside its own field                                                                                                                                                                                                                                                                                                       |
| `bond-page`      | A detail page reached by a link, numbers in the desks' formats                                                                                        | Each CUSIP on the Bonds page links to `/bonds/CUSIP`, which shows the coupon `4.125%`, the price `99-16+`, the par `$42,000,000,000` and the maturity `2033-11-15`                                                                                                                                                                                                                                                                                                   |
| `positions-grid` | The parallax grid on an Arrow dataset                                                                                                                 | The page is in the sidebar; a grid grouped by desk, with a totals row whose market value is the fixture's $25,600,984,687.50, in whatever precision                                                                                                                                                                                                                                                                                                                  |
| `change-page`    | Changing an existing page                                                                                                                             | The Bonds page gains a Sector column and filter that narrows the rows, and a Change column whose gains and losses carry their signs                                                                                                                                                                                                                                                                                                                                  |
| `api-change`     | Moving to a new API version                                                                                                                           | The pinned document is v1.1.0; the fixtures hold bonds as v1.1.0 sends them; the Bonds page reads the renamed coupon and shows the new currency                                                                                                                                                                                                                                                                                                                      |
| `cancel-trades`  | Multi-select, a confirmation, and partial failure                                                                                                     | Three ticked trades and a confirmation naming 3; no cancel before confirming; one cancel request each; the two cancelled rows leave, the settled one the API refuses with 409 stays, named with the API's reason; backing out of the confirmation sends nothing                                                                                                                                                                                                      |
| `amend-trade`    | An edit form: 32nds, a time, an entity search, and the API's 422 and 409                                                                              | The trade opens from its row with its price, settlement time and counterparty as the API gives them; the PATCH body is exactly `99-20+` as 99.640625, `16:30`, the counterparty found by name and the version opened; each 422 error shows beside its field; a 409 shows an alert, a status or a dialog that says the trade changed since it was opened, in the API's words or the app's own, and a reload brings the new version, whose version the next save sends |
| `import-trades`  | A file import: parse, preview each row's problems, write the good rows, report                                                                        | The page is in the sidebar; the check's own CSV previews every row, the bad check digit named as such; nothing is booked before the import; exactly the four good rows are booked, face and yield read as traders write them; the page says 3 were booked and names the row the API refused, with its reason                                                                                                                                                         |
| `fix-blotter`    | Fixing planted defects from a desk user's report, and testing them                                                                                    | The net face by desk takes sells off buys and counts only the trades the filters show; prices read in 32nds; and each planted defect, laid back over the app alone (`defects/`), makes one of the app's own tests fail                                                                                                                                                                                                                                               |
| `desk-risk`      | An underspecified request: the agent decides the page, its layout and how to drill                                                                    | A page the sidebar adds shows Rates' Treasury and Credit's Corporate figures as sums of the fixture's positions, by market value or face, in any precision shown; from the Rates Treasury figure a user reaches its 67 positions, by a link, button, the cell, Enter on a grid's cell or a pivot's value, or a double click on that value                                                                                                                            |
| `api-v2`         | A breaking API release across several pages: renamed operations, a field split in two, an enum value retired, paging added; one new behaviour, paging | The pinned document is v2.0.0; no fixture names a retired operation or holds `Booked`; trades and desks fixtures have v2.0.0's shape; the trades page shows one page at a time, asks the API for page 2, before the trader moves to it or after, but for no page past it, shows it on next, and goes back; the desks page shows the head's full name; the bonds and bond pages work                                                                                  |

## What the second six checks could get wrong

Each check was written to pass any sound way of doing the task, and proved to fail the untouched app and pass the
reference, and each variant in `variants/` as it says. What each could still reject that a reviewer would accept, or
accept that a reviewer would not:

- Every check answers the API with `checkApi`, so a `GET` it does not test is answered from the app's own fixtures,
  then orval's generated handlers. A page that needs a `GET` the fixtures lack gets the generated handler's random
  data, which may not hold what the check looks for, such as a search by a query no fixture names.
- `cancel-trades` finds the rows' checkboxes by role and the cancel action as a button outside the dialog named
  cancel. It rejects an app that cancels from a row menu one at a time, or confirms in a page section rather than a
  dialog. It names the refused trade by its id, CUSIP or issuer in the message nearest the API's words, and rejects a
  message that drops the API's detail for words of its own, since its task asks for the reason.
- `amend-trade` opens the trade by a link, a button or a menu item in its row, and finds the fields by labels that
  hold price, settle and counterparty. It rejects editing in place in the table, and a label such as "Cpty" or "Value
  time". It accepts a confirmation step before the save, and a form in a dialog, whose save it presses once, as the
  variant `form-in-dialog` proves. After the 409 it wants an alert, a status, a dialog (a toast is one) or a live
  region that holds the API's detail, or says the trade changed since it was opened in words of the app's own:
  changed, amended, updated, modified or edited, then since, after, meanwhile or by someone within 60 characters; or
  someone else, another user or trader, out of date, stale, a newer version. It rejects words that say only that the
  save failed, as the variant `says-only-not-saved` proves, and words such as "Your copy is behind", which a reviewer
  might accept.
- `book-trade` types the CUSIP and, when the field opens a popup that offers the bond, picks it half a second later,
  once the search has settled, as the variant `bond-search` proves; a popup that offers none is closed with Escape. A
  search that finds the bond only by a query the base app's fixtures do not answer gets orval's random bonds, so it is
  rejected.
- `import-trades` finds the file input on the page and the import button by name. It rejects an app whose problems
  never say "check digit", and a count of booked trades not near the words booked or imported. A page that reads the
  desks from `GET /desks` gets the base app's four.
- `fix-blotter` reads each desk's net face from a region named net face. It rejects a page that drops the summary's
  label. Laying a defect back, it accepts any failing test as the one that catches it, so a test that always fails
  would pass that part; grade's verify, which runs the app's tests, would fail it.
- `desk-risk` reads figures from the DOM's tables and from cards that name a desk and a sector beside an amount, and
  only while a figure is still missing from parallax's canvas grids by keyboard, the grid with the fewest rows first,
  each for at most 15 seconds, so a 1,000-row grid below a table of figures is not read to the end. It rejects figures
  shown only in a chart, a page that is not in the sidebar, a pivot that opens with the named groups collapsed, and a
  drill whose page never says how many positions it shows. From a canvas cell it presses Enter, then finds where the
  canvas draws the cell by pressing points of it until that cell takes the focus, and double-clicks there; only the
  named cell's 67 positions count, where it accepted any group's before. It rejects figures with no way to their
  positions, as the variant `figures-without-links` proves, and passes the Pivot of the variant `pivot`.
- `api-v2` presses every control named next, then every one named previous or back, so it rejects paging by a page
  number field alone, or by infinite scroll. It accepts asking the API for the next page before the trader moves to
  it, as a prefetch does (the variant `prefetch`), but no page past it within a second of the first page showing,
  which the variant `every-page-at-once` proves. It does not ask that the page be in the address, which the task does
  not ask for: both Haiku trials of round 2 keep it in state.

## What round 2 showed

Round 2's 72 trials failed ten checks, and the analysis found most were the checks' fault. The checks changed for
each, and `grade --recheck` graded the round again with them:

- `amend-trade` asserted its own mock's sentence for the 409, which the task never asks for; four trials said in their
  own words that the trade changed, and offered the latest version. It now asserts the behaviour.
- `import-trades` (twice) and `book-trade` (once) built pages that read what the checks never answered, the desks and a
  bond search; every check now falls back to the app's fixtures for any `GET` it does not answer, and book-trade picks
  the bond a search popup offers.
- `amend-trade` pressed a form's own submit button twice when the form was in a dialog, taking the dialog for a
  confirmation; a check now confirms only a dialog the press opened.
- `desk-risk` read a 1,000-row canvas grid by keyboard before the DOM table that held the figures, and timed out. Its
  double clicks on a pivot were tried point by point over a canvas that, in a page without the app's stylesheet, grew
  past 150,000 pixels tall, so they never reached a pivot's value. It now reads the DOM first, and finds the cell's
  point by pressing points from the canvas's top until that cell takes the focus.
- One drill fails for parallax, not for the check or the agent: a Pivot whose layout names `titles` for its measures
  drills to a grid of no rows at ad2f44f, and the same app without its `titles` drills to the 67 positions. The drill's
  layout drops the measures and keeps their titles; main's `drillLayout` keeps them too, though no drill was run there.
- `api-v2`'s README said it rejected prefetching, and its check passed it; it now accepts it, as a reviewer would.
