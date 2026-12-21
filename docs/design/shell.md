# The app shell

Part of [the basis-ui design](../design.md). [The decisions](../decisions.md) give each decision's date and reason.

## The app shell and sign-in

The app shell owns startup, sign-in (it attaches the user's JWT to every request through orval's custom fetch), routing,
the generated client, telemetry, and how errors are shown, reading RFC 9457 problem details. It answers the sign-in
problems basis's contract names by their type: `invalid-token` means the token is no longer good, so the shell has the
sign-in adapter renew it and sends the request once more, and, when the adapter cannot, signs the user out through it
and says the session has ended; `sign-in-required` asks the user to sign in; and `keys-unavailable`, a 503 while the
sign-in system's keys cannot be fetched, is retried and never signs the user out. A request outside TanStack Query, a
dataset's `arrowResponse`, goes through the same retries and answers. When the signed-in user becomes another or
nobody, the shell raises `basis:sessionchange` on `window`, and whatever holds a user's data outside the query cache,
parallax's datasets among it, drops it.

Sign-in is Windows authentication, the maintainer's decision of [2026-11-13](../decisions.md#decided): the browser signs the user in to a token
endpoint with their Windows account, the endpoint answers with a JWT holding the user's name and roles, the app keeps
it in the browser's local storage, and every API request carries it as a bearer token, so the firm's backends share
one system. `@basis/ui` ships the adapter, `windowsSignIn`, whose endpoint, answer and claims' names are options with
defaults, since they are the firm's and nothing of the firm's is in this repo. It reads the token's payload and never
verifies it, as the API does: it drops empty or non-string roles, deduplicates repeated roles, falls back to the user's
id when the name claim is absent or blank, ignores a non-finite `exp`, clears corrupt stored tokens, and falls back to
in-memory token storage only while browser storage throws (so a token removed by another tab still triggers a fresh
fetch). It renews the token before its `exp`, once for every waiting request, and again without
a word when an API answers `invalid-token`, and only the endpoint's own refusal ends the session. When a renewal answers
a different person, `windowsSignIn` notifies the shell through `SignIn.onUserChange`, which updates `useUser()`, drops
cached queries and mutations, and raises `basis:sessionchange`. A startup refusal (`SessionEndedError`, 401 or 403 from
the token endpoint) renders an actionable "Could not sign in" screen with distinct guidance for 401 and 403 and a "Try
again" action rather than a generic error; malformed or empty JSON responses from the token endpoint report that no
token was returned rather than throwing a raw parse error. When a bearer token pushes the `Authorization` header past
8,192 bytes (8 kB), the shell emits one `sign-in.large-token` telemetry event naming the token and header sizes and the
server-side fix (mapping directory groups to application roles in the token endpoint); an HTTP 431 response is described
as "The request headers are too large" with the same guidance, is never retried, and never triggers a renewal loop. A
role on the user decides what a page shows; the API stays the judge of what the user may do. `fakeSignIn`, whose key
is public (and whose base64url encoder chunks bytes so large payloads never hit call-stack limits), is for
`vp dev`, tests and fixture builds: the template picks the adapter by `import.meta.env`, so the bundler drops the fake
from a production build, and `vp run verify` fails a production build that still holds its key. Feature code reaches the
backend only through the generated client, which Oxlint's built-in `no-restricted-imports` and the preset's own
`basis/no-fetch` enforce; it replaced `no-restricted-globals`, whose help told an agent to shadow `fetch` with a local
variable.

## The shell's parts

**The shell's parts.** A sidebar built from the route tree, its pages in their groups, breadcrumbs that a page's data
can title, a user menu whose trigger truncates long names or `DOMAIN\account` ids to stay within the sidebar width and
whose open menu shows the signed-in user's full name (wrapping cleanly) and email when present above the mode, density,
and motion choices, a banner naming the environment, a command palette
(Ctrl+K) filled from the routes and the app's commands, each with its keywords, group, icon and shortcut, a shortcut
registry with a `?` overlay, and one tooltip delay. `AppShell` takes slots for its header and the sidebar's header
and footer, so an app adds its own parts without leaving the shell, and each page is a `Page`, a header of its title
and actions over content that scrolls or fills the window, as a grid needs. Shortcuts have scopes: the page shown
is one, so its keys are its own and win over the app's. They also have layers: a dialog's or a sheet's content is
one, whose keys run while it is in front, the page's waiting behind it, so a ticket's `mod+s` books the ticket and
no app's author marks anything to make it so. For the keyboard and a screen reader, Tab's first stop is a skip link
to the main region; a change of page, but not of its search parameters, moves the focus to the new page's heading
and speaks its title, as a screen reader hears nothing of a page that changes under it; and the sidebar slid off
the canvas is `inert`, out of the tab order with its panel (step 9.3, 2026-12-04). Two shortcuts that take the same keys in one scope are a
conflict, logged as an `ERROR` line with its fix rather than thrown, since the two often meet only in some state of
a page and a throw would take the page down for its users. The same error toast raised again within 10 seconds,
while it is open, counts on it rather than stacking. A page's saved views are `SavedViews`, a menu that applies,
saves, updates, renames, deletes and makes default a named view of any JSON state, a grid's, pivot's or chart's
layout or a table's with its filter bar's values, over a store in the browser's storage or over the app's API, each
reading a view back through the page's own parse so that an old view the page no longer takes is dropped (step
6.6.3, 2026-11-11). Master and detail are `MasterDetail`, a list beside the selected record on a Resizable handle,
its selection in the address so that it is a link and Back steps through it (step 8.3, 2026-11-28). The environment banner is a labelled bar in production, where loudness protects
users, and a thin stripe with a badge beside the app's name in development and QA, where a full bar was the most
saturated thing on every page (step 8.2). A page's header takes an eyebrow, meta beside its title and tabs flush to
its rule; a section within it is a `SectionHeader`.

## The user's preferences

The user chooses a mode (system, light or dark), a density (compact, the default by the maintainer's choice of [2026-11-07](../decisions.md#decided), or comfortable), a motion (full, the default, or reduced), and a theme (step 6.5.5, 2026-11-09), of which one ships, Ink, since
[2026-12-13](../decisions.md#decided). Reduced
motion stops every transition and animation as `prefers-reduced-motion` does, for a desktop whose Windows setting is
not the user's to change; either one stops them. They live in one cookie, `basis-ui-preferences`, whose value is the
four joined by dots, as `dark.compact.full.ink`; a value written before the motion or the theme was, or naming a
theme no longer shipped, since a cookie can outlive a theme, reads the missing or unknown part as the default's: a
cookie or a declared default naming `default`, `desk`, `high-contrast` or `editorial`, the themes removed on
2026-12-13, keeps its mode, density and motion and shows Ink, and the cookie is written with `ink` at the user's next
change. The
cookie sits on the parent domain the firm's apps share, which an app names in `BasisApp`'s `preferencesDomain`, so
that every app follows one choice, and a page left open changes when another app changes it. A page on a host outside
that domain, such as `localhost` in development, keeps the cookie for itself, since a browser refuses it otherwise,
and without the option every app keeps its own choice. A choice an app kept for itself before is moved onto the
domain when the app starts, since a browser lists the older cookie first and it would hide the shared one. A browser
lists cookies of one path oldest first, keeping a cookie's first creation time when it is written again, so an app
without the option, on a host under another app's shared domain, is sent both cookies in no order that tells them
apart: the cookie an app keeps for itself carries `.host` after the four parts, and both readers take it first. An app
declares the preferences a first visit starts in, in the cookie's form, on its `index.html`'s root,
`data-default-preferences`, which the head script applies before the first paint (2026-11-27): an app for one desk can
open dark and comfortable without a flash of the light, compact base. It is the HTML, not a prop, because only the HTML is read before the
page draws; the user's choice, once made, wins.

No event tells a page that another origin changed a cookie they share: `storage` and `BroadcastChannel` stay within
one origin. The cookie store's change event does cross: in Chromium 158, over HTTPS, a page on one subdomain received
the event when a sibling subdomain set the cookie on their parent domain, even with the page in a window left in view,
which gets no focus event. The cookie store exists only on a secure page, so a page served over plain HTTP, or in a
browser without it, reads the cookie again when its window takes the focus or the page is shown again. The user menu
reads the cookie again as it opens, and a change there keeps what is stored for the rest, so it never writes back a
choice another app has since changed. A script in the page's head applies them before the first paint, and sets
`color-scheme` to match, so scrollbars and native controls follow; a test holds it to the same answers as its
TypeScript twin for every value and for cookies older, garbled or among others. It puts the theme's name in
`data-theme` on the root, the default's too, as `data-density` always names the density, so that whatever reads it
need not know which theme sits at `:root`. The names come from the generator: `vp run @basis/ui#theme` writes them
into `theme-names.ts`, which a test compares with the themes, so the head script, the user menu and `vp run shot
--theme` know the themes without an app shipping their inputs. The user menu offers the themes only once more than one
ships, since a choice of one is no choice and would lengthen every app's menu, so with Ink alone it offers none.

In `AppShell`, a collapsed sidebar in `dev` or `qa` keeps the environment badge visible in the header, and
`document.title` tracks the active page breadcrumb with a `[DEV]` / `[QA]` prefix. `CommandPalette` merges page-scoped
commands registered via `usePageCommands`, supports optional async `searchEntities`, tracks recent items, and caps
rendered entries at 100. `ShortcutProvider` supports two-key chords (such as `g b`), warns in development on
browser-reserved Windows Chrome/Edge combos, and includes a WCAG 2.1.4 toggle for single-key shortcuts. `BasisApp`
handles failed re-sign-in prompts with a retryable toast, warns on dropped mutations whose outcome is uncertain, and
reports sampled INP, CLS, and LoAF timings to `Telemetry`.
