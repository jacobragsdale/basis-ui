# Seeing the UI and testing

Part of [the basis-ui design](../design.md). [The decisions](../decisions.md) give each decision's date and reason.

## Seeing the UI

Agents need to see what they build, so the UI runs without a backend. In fixture mode, MSW's service worker answers
every request under `/api` from three sources, in this order: the records `basis records export` writes into
`.fixtures/`, the synthetic responses the app commits in `fixtures/`, and the handlers orval generates. The first record
or fixture whose method, path and query match the request answers, each folder's files in the order of their names,
and one whose `body_match`, a part of the request's JSON body, the body holds before one without, so one `POST` can
answer a success and another body a 422.
Records and fixtures share one format, basis-ui's, which `@basis/ui` ships as a JSON Schema that basis tests its export
against: one JSON file for each exchange, holding the operation's id, when it was recorded, the request's method, its
path without `/api`, its query and its body, and the response's status, the headers that matter to a UI, and its body,
as JSON or as base64 bytes with their media type. A record never holds the bearer token: a request keeps no headers,
and a JWT anywhere in a record is refused. A request for Arrow is answered only by a fixture, since orval's handlers
make random bytes, and a request no source answers gets a problem that says what to add. Every file is checked against
`openapi.json` when `vp dev` starts and when one changes, and each in `fixtures/` by `vp run verify`, so a fixture a
newer document has left behind fails with an `ERROR` line rather than serving an answer the API no longer gives. A JSON
body is checked against its status's schema as the generated client reads it, by Zod's `fromJSONSchema` over the
document's components: each field the schema declares is checked, and one it does not declare passes, since the
client drops it. `vp run fixtures new OPERATION` writes a fixture whose body the schema accepts, from the schema's
examples or the smallest values each field's type, format and pattern allow, and, with `--status`, an error's problem
details at another path parameter than the success's.

`vp dev` starts the app in fixture mode with no code in the app: the preset rewrites `index.html` to start the worker
before the app's entry runs, emits only request-matching metadata in `virtual:basis/fixtures` while reading each matched
fixture's JSON record on demand (cached in memory) through `__basis/fixture-body/`, and dynamically imports orval's
generated MSW handlers (`client.msw.ts` and `@faker-js/faker`) only when no record or fixture answers a request. MSW's
worker copies each response it relays for its life-cycle events, and a copy nobody reads holds the whole body in memory
and keeps a download the page gave up running to its end, so fixture mode cancels each copy as it arrives: measured on
2026-12-10 with the showcase's 290 MB of trades, the tab held 2.0 GB before and 1.1 GB after, and the second request
React's strict mode makes in `vp dev` stopped at once instead of doubling the download. It
reports each answer and its source through the telemetry interface, which writes to the browser's console, and in the
`x-basis-fixture-source` and `x-basis-fixture-file` headers of the answer. `BASIS_API_URL` sends `/api` to a live API
instead. The app runs on a port derived from its
folder, the same on every run and another in another git worktree. `vp dev` records its process id and port in the
app's `node_modules/.cache/basis-ui/dev-server.json`, and `vp run dev-stop` stops exactly that process: agents in the
first round of trials started `vp dev` to take a screenshot, then had no safe way to stop it, and stopping a server by a
name pattern ends the agent's own shell and, on a shared machine, everyone's servers. `vp run shot ROUTE` starts its
own `vp dev` and stops it, or uses the app's running one, and writes a screenshot, the page's accessibility tree, its
console errors, each request to `/api` with its status and source, and axe's check, a violation failing it. The API's
4xx answers to a query or a mutation are listed in the console file but fail no shot: `BasisApp` reports every failed
request to telemetry, which logs it as an error, but a 422 placed on a form's fields or a 404 in an `ErrorAlert` is the
page working, and a shot of a form's refusal was failing for it. It sets the mode, density and theme through the preferences cookie, as a user does, never by editing
the page; it takes steps, a click, a hover, typing, a key or a wait, so an agent sees a page after an action without a
second tool; `--all` pictures every route of the router; and `--json` prints one line an agent reads. Agents drive the
browser further with Playwright CLI, which Microsoft built for coding agents.

A test's waits are sized for a slow machine: `@basis/ui/testing` gives `findBy...` and `waitFor` 3 seconds, where
Testing Library gives one, and `basisTest()` gives a test in the Node DOM the 15 seconds Vitest gives one in a
browser. On 2026-12-05 a scaffolded form's test, right as written, failed on a loaded build agent, where the page's
first render took over a second; the firm's Citrix desktops and build agents are no faster.

A test sees a page without a browser: `checkRoutes(routeTree)` in `@basis/ui/testing` renders every route of the
router in `BasisApp`, in happy-dom, its requests answered as `vp dev` answers them. The fixture-mode plugin gives a
test the fixtures in `fixtures/`, never `.fixtures/`, through a setup file `basisTest()` adds, so the app's test is
one line. A route's test fails with an `ERROR` line for each request nothing answers, in fixture mode's words; each
request only orval's generated handlers answered, whose made-up data proves nothing about the page, with the
`vp run fixtures new` that gives it a fixture; each
error reported to telemetry, raised as an error toast or written to the console; a page that never finishes
loading; and each axe violation. A route with a parameter opens at a value a fixture gives it: one whose path the
route matches, or one whose operation's path parameter shares the route's parameter's name, as `vp run new` names
them. `params` names a sample where none does, and a route without one fails with a line that says how to give it one;
`skip` names a route whose page cannot be opened in a test, with the reason. A `GET` fixture no page asked for is a
`WARNING` line, not a failure, since another test may ask for it. A route's test proves the page opens on fixtures; it
reads none of its content and presses nothing, which the app's own tests do, with `mockApi`, whose `requests` lists
what the app sent and which fails a test on a request no handler takes.
`expectAccessible()` runs the same axe check in any test. A test leaves out the rules that measure the page as
drawn, which need its layout and its stylesheet: colour contrast, a link told apart by colour, target size and
scrolling regions. It also leaves out those that read `index.html`. It does so in Chromium as in happy-dom, so a test
gives the same verdict with a browser or without; `vp run shot` checks those rules on the page as drawn. happy-dom
lacks the browser's rule that hides an element marked `hidden`, so the check adds it while axe runs there, and an
empty tooltip waiting to show is hidden in both. What a test
checks is the most of WCAG an agent breaks: names, labels, roles, ARIA, landmarks, headings, lists, tables, ids and
focus.

For testing `windowsSignIn` and shell identity handling without Active Directory or Kerberos, `@basis/ui/testing`
exports `syntheticDirectory` and `simulatedTokenEndpoint` (test support only; no production bundle holds them).
`syntheticDirectory` builds a deterministic 4,000-person corporate org chart (`CONTOSO\first.last`, `contoso.test`)
from a seed, with one firm head, 6 to 9 levels, uneven spans of control, several hundred nested domain groups expanded
transitively, and named edge accounts (a user in 275+ transitive groups, a 3-group baseline user, no groups, no display
name, no email, non-ASCII name, very long name and account, disabled account, two accounts differing only in case, and
an absent account). `simulatedTokenEndpoint(directory, options)` provides a simulated `fetch` for
`windowsSignIn({ fetch })` that answers `200` with a simulated JWT (carrying raw directory groups or server-mapped roles
via `mapRoles`), `401` with `WWW-Authenticate: Negotiate` for nobody or an unknown account, or `403` for a disabled
account, with `setAccount` and `setTtl` to simulate user switches and expiry between requests. It is a simulation: no
Kerberos or Negotiate exchange runs.

Screenshots differ between operating systems, as Playwright's docs warn, and the desktops run no Docker to pin a Linux
image in. So visual baselines are made and compared only in WSL, with the Chromium build Playwright pins and the fonts
`@basis/ui` bundles, and on Windows `vp run verify` says it skipped the comparison and to run it in WSL. An agent on
Windows still takes screenshots to look at, and where Playwright's Chromium could not be downloaded, `vp run shot` and
the budget take the Microsoft Edge every Windows desktop has, and say so. `vp run shot --compare DIR` compares each
picture with its baseline with Playwright's comparator, giving the changed pixels and a diff. Not yet: an app keeps no
baselines, and `verify` compares none. This repo's gallery has its baselines, made and compared in the pinned Playwright
image as parallax's are.

`vp run shot --compare DIR` compares an app's pictures with its baselines; `verify` and `review` do not yet run it, as
an app keeps no baselines yet. The gallery's exist, as [The gallery](#the-gallery) says.

## The gallery

A gallery in this repo shows every component in both modes and both densities, and a page of the theme's tokens read
from the generated stylesheet: each colour with its contrast against the surfaces it sits on, the type scale, the radii,
the shadows, the motion and the chart palettes. Screenshots are few, by the maintainer's decision of
[2026-11-11](../decisions.md#decided), which replaces step 6.2a's matrix of every section in every theme, mode and
density, 1,200 pictures that cost on every change: `vp run @basis/gallery#shots` compares eleven whole pages with their
baselines pixel for pixel in the pinned Playwright image, the busiest four in the default theme, light and dark, the
theme's tokens, and one page in each other theme, and CI runs it when `@basis/ui` or the gallery changes. A new
component, state or feature gets no baseline as a matter of course: unit and DOM tests prove its behaviour, and
`checkTheme` that every theme holds. A screenshot is taken where the eye is the only judge, such as a change of theme or
layout or a visual defect, and then the narrowest that answers, one section or page in the default theme, one mode and
one density, looked at and not committed. The same command runs an axe accessibility check on every section, alone, its
menus, dialogs, popovers, tooltips and toasts open and its hovered, focused and pressed examples forced through
Chromium's DevTools protocol, in the default theme, light and dark, at the compact density, recording no picture: WCAG
2.2's levels A and AA and axe's best practices, a violation failing it with the section, the rule and the element; a
rule off for a section is listed with its reason beside the spec. A render matrix renders every section, on its page and
alone, in Chromium and in a Node DOM, in both modes and densities, with no console error. `vp run shot` runs the same
check on an app's pages, with Base UI's exceptions that hold in every app, each by its rule and a selector.
