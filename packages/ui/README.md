# @basis/ui

The firm's React design system and toolchain: the theme, the components and their icons, the Vite+ preset, the app
shell (`BasisApp`, sign-in, telemetry and error display), the generated API client's configuration and tasks, and the
numbers, dates, securities and utils modules.

This README is for an app built on `@basis/ui` and the agent that writes it. `vp run docs` prints it, a section at a
time, and every component, hook, function and type the package exports, as [Looking things up](#looking-things-up-vp-run-docs)
says. What changed in each version is in `CHANGELOG.md`, which `vp run docs ui/changelog` prints. How the package
itself is built, and how a component is added to it, is in basis-ui's repo, in `packages/ui/CONTRIBUTING.md`.

## Getting started

basis-ui is what the firm's web UIs are built on: `@basis/ui` gives an app its components, its look, its app shell and
its checks, and `@basis/ui/analytics` its grids, pivots and charts. An app is a repo of its own, made from a template,
that calls a basis API through a client generated from the API's document, and runs with no API at all while it is
written. Agents write most of the code, and one command, `vp run verify`, says whether a change is right and how to
fix it when it is not.

On Windows, read [On Windows](#on-windows) first: a desktop behind the firm's proxy needs one setting before step 1.

1. **Install Vite+**, whose `vp` runs everything below. In PowerShell, `irm https://vite.plus/ps1 | iex`; in WSL or
   Linux, `curl -fsSL https://vite.plus | bash`. Open a new terminal, and `vp --version` prints `vp v1.5.0` or later.
2. **Make the app's repo**: `vp dlx @basis/create positions-ui`, then `cd positions-ui`. The folder holds an app on a
   sample API, with the framework's files, its agent files and its hooks, in a git repo.
3. **Install it**: `vp install`, then the browser the tests and screenshots use, `vp dlx playwright@1.65.0 install
   chromium`. `vp run doctor` then prints `ok` for each check of the machine's setup, or the fix for each that fails.
4. **Run it**: `vp dev` prints `Local: http://localhost:PORT/`, on a port of the folder's own, and a line saying fixture
   mode answers `/api` from `fixtures/`. Open the address in Chrome or Edge: the home page, and in the sidebar the
   sample's pages, with no API running. Stop it with Ctrl+C.
5. **Name it**: as the app's `AGENTS.md` says, its name in `package.json`, `index.html` and `src/routes.ts`.
6. **Call its API**: `vp run client-pull URL`, with the deployed API's address, or `vp run client-pull PATH TAG`, with
   a clone of the API's repo and a tag, copies the API's document and generates the client; then delete the sample,
   as `AGENTS.md` says. [Calling the API](#calling-the-api) says how a page uses the client.
7. **Add a page**: `vp run new table trades --operation list_trades`, with an operation from the API's document,
   writes the page, its test and its route, and a fixture where none answers the operation yet, and prints what to
   run next. `vp run shot /trades` writes the page's screenshot, its accessibility tree and its console to `.shots/`,
   starting its own `vp dev` and stopping it after, so no server needs to be running.
8. **Sign in**: the template's `src/sign-in.ts` signs in with the firm's Windows sign-in in production, and with a fake
   user in `vp dev`; set its token endpoint as [Sign-in](#sign-in) says.
9. **Check it**: `vp run verify` runs every check and ends `vp run verify passed 10 of 10 stages`, or with one
   `ERROR` line for each failure, which says how to fix it. The commit hook runs its quick stages and the push hook
   all of them.

The sections below are the reference: each says what one part does, and `vp run docs` prints any of them in the app.

## On Windows

The firm's developers work on Windows, and basis-ui is proven there; WSL works too, where it is cheap to keep. What a
Windows desktop at the firm needed, in the order it was met:

- **The proxy's certificate.** Behind a proxy that inspects TLS, Vite+'s installer, `vp install` and every Node tool
  fail on the certificate until `NODE_EXTRA_CA_CERTS` names the proxy's root certificate. Set it for good, then open a
  new terminal: `setx NODE_EXTRA_CA_CERTS C:\path\to\root-ca.crt` on Windows, or
  `export NODE_EXTRA_CA_CERTS=/path/to/root-ca.crt` in `~/.profile` in WSL. `vp run doctor` makes one request to the
  app's registry, and names the setting when the certificate stops it.
- **Node, in WSL.** Vite+ runs the Node first on the `PATH` until told otherwise, and Ubuntu's is 18, where the app's
  install stops with an `ERROR` line that names Node 26. `vp env on` makes Vite+ run the Node the app pins in
  `.node-version`; open a new terminal and run `vp install` again.
- **Chromium's libraries, in WSL.** A fresh Ubuntu lacks libraries Chromium needs, so the browser downloads but does
  not start: `vp dlx playwright@1.65.0 install-deps chromium` installs them, with `sudo`. `vp run doctor` starts the
  browser and names the command when it cannot.
- **Git Bash's paths.** Git Bash, where Claude Code runs commands on Windows, rewrites an argument that starts with
  `/`, so `vp run shot /trades` reaches the task as `C:/Program Files/Git/trades`. `vp run shot` takes such a route
  back, and names `MSYS_NO_PATHCONV=1` for one it cannot: `MSYS_NO_PATHCONV=1 vp run shot /trades`.
- **A variable for one command.** The docs write `BASIS_TEST_DOM=node vp test`, as a POSIX shell does. In PowerShell,
  set it and run the command, then remove it: `$env:BASIS_TEST_DOM = "node"; vp test; Remove-Item Env:BASIS_TEST_DOM`.
  In cmd, `set "BASIS_TEST_DOM=node" && vp test`, the quotes keeping the space before `&&` out of the value, which
  stays set for the rest of the session.
- **No Chromium download.** Where a desktop cannot reach Playwright's download site, `vp run shot` and `vp run budget`
  use the Edge every Windows desktop has, and say so, and `BASIS_TEST_DOM=node vp test` runs the tests in a Node DOM.
  `PLAYWRIGHT_DOWNLOAD_HOST` names a mirror where the firm has one.

Keep one clone for each: a clone's `node_modules` is installed for the system that installed it, so Windows and WSL do
not share one.

## Versions, upgrades and help

Install only `@basis/ui` for components and analytics. Existing apps can keep the matching
`@basis/parallax` compatibility package during migration. Change imports to `@basis/ui/analytics`
(including worker imports), remove the old dependency and run `vp run sync`. The analytics files
carry the Apache-2.0 license in `analytics/LICENSE`. The core keeps its MIT license.

An app pins `@basis/ui` exactly. Its analytics entry ships in the same tarball. Before 1.0 a
release may change what an app writes; each such change is an entry in `CHANGELOG.md` that ends with "What to do:",
and a change a program can make ships as a codemod. `vp run upgrade` moves the app to the latest release: it prints
the entries between, rewrites the framework's files, runs the codemods and `vp run verify`, and ends with what is
left to do by hand, as [Upgrading](#upgrading-vp-run-upgrade) says.

Every `vp run` task the preset gives reads its arguments the same way: a flag's value follows it, as `--stage lint`, or
follows `=`, as `--stage=lint`; `--help` prints how to run the task, naming its flags, and runs nothing; and a flag the
task does not take fails with one `ERROR` line that says the same.

A component the app needs and `@basis/ui` lacks, or a fault in either package, goes to basis-ui's repo as an issue,
with what the app needs or the `ERROR` line and the command that printed it. An app never works around the framework
in its own files: the drift check refuses that, and the fix belongs in the package, where every app gets it.

## Browsers

An app on `@basis/ui` runs in Chrome and Edge 144 or later, on Windows, which is what the firm's users and developers
run. 144 is the first release with `Temporal`, which the dates module uses. In a browser without it, such as Chrome or
Edge before 144, the page shows one line naming the browser it needs, and the one it found, in place of the app: the
head script checks before any of the app's modules loads, since a module that uses `Temporal` fails as it loads, before
React can draw anything.

## How to build an app on @basis/ui

An app takes its checks, its plugins, its stylesheet, its components and its icons from this one package, and declares
no styles of its own.

Prerequisites: an app repo, in git, with `react` and `react-dom` 19.3, `@tanstack/react-query` 5, `@tanstack/react-router`
1 and `zod` 4 as dependencies, and `vite-plus` 1.5.0, TypeScript 7.0, `msw` 3 and `@faker-js/faker` 10 as dev
dependencies. Until `@basis/ui` is published to the internal feed, install it from a tarball made with `vp pm pack`
in basis-ui's `packages/ui`. Those, `@tanstack/react-form`, `apache-arrow`, `@types/react`,
`@types/react-dom` and `vitest-browser-react` are the packages an app may depend on: `vp run sync --check` refuses any
other, and names what replaces one basis-ui decided against, such as `recharts` or `react-hook-form`. A new one is
added to `@basis/ui`'s list by basis-ui's maintainer.

orval, which generates the client, brings TypeScript 6 with it, through `@orval/zod` and `@orval/hono`. Keep one
TypeScript in the tree by overriding it in `pnpm-workspace.yaml`, then reinstall and check that `pnpm why typescript`
finds one version, again after each orval upgrade. orval also brings esbuild, whose install script pnpm refuses to run
unless told; it only checks the binary pnpm installs anyway, so tell pnpm not to run it:

```yaml
overrides:
  typescript: 7.0.2 # the app's own TypeScript
allowBuilds:
  esbuild: false
```

To set the app up:

1. Make `vite.config.ts` the preset, its plugins and its tests:

   ```ts
   import { basisPlugins, basisPreset, basisTest } from "@basis/ui/preset";
   import { defineConfig } from "vite-plus";

   export default defineConfig({
     ...basisPreset({ budget: { "/": { css: 32, js: 180 } } }),
     plugins: basisPlugins(),
     test: await basisTest(),
   });
   ```

   `basisPreset()` brings the lint, format and staged-file configuration, with `@shadcn/lint`'s design-system rules,
   and the `vp run` tasks. Its `budget` is what each route may load, which `vp run budget` checks, as
   [Weighing the build](#weighing-the-build-vp-run-budget) says. `basisPlugins()` adds React with the React Compiler, which fails the build on a component
   that breaks the rules of React with an `ERROR` line naming the fix above the compiler's own text, Tailwind, and the head script: an inline `<script>` that `vp dev` and `vp build`
   write at the end of `index.html`'s `<head>`, which applies the stored mode, density, motion and theme before the first paint. Its
   text is `headScript`, exported from `@basis/ui`; the app keeps no copy of it. In `vp test` it also has Vite
   pre-bundle what every module under `src/` imports before the tests start, and names each of those packages and
   their modules in `optimizeDeps.include`, so a page's first import of one, such as `@tanstack/react-form` in a form
   or `@basis/ui/dates`, changes the hash Vite keeps its pre-bundled files under and is bundled before the next run's
   tests start. Found mid-run, it would reload the test pages under the tests onto a second copy of React, and the
   first run after the new page would fail with `Cannot read properties of null (reading 'useId')`. In `vp dev` it serves the app on a
   port of its own and in fixture mode, as [Running the app in fixture mode](#running-the-app-in-fixture-mode) says.
   `basisTest()` runs `vp test` in headless Chromium through Playwright.

2. Install the Chromium that the preset's Playwright pins:

   ```sh
   vp dlx playwright@1.65.0 install chromium
   ```

3. Make `src/styles.css` this one line, and import it from the entry module, `src/main.tsx`, as `import "./styles.css";`:

   ```css
   @import "@basis/ui/styles.css";
   ```

   It brings Tailwind, the theme with its fonts, and the classes the components use, which Tailwind would otherwise
   miss, since it does not scan `node_modules`. An app that uses `@basis/ui/analytics` adds
   `@import "@basis/ui/analytics/styles.css";` below it, and nothing else: an app declares no colour, utility, variant or
   class, and `vp run sync --check` fails on a stylesheet, a `tsconfig.json` or a `vite.config.ts` that holds more than
   the lines this list shows, a budget and `basisTest({ browser: false })` aside.

4. Make `tsconfig.json` extend the strict tsconfig, which also sets JSX and Vite's client types:

   ```json
   {
     "extends": "@basis/ui/tsconfig.json",
     "include": ["src", "vite.config.ts"]
   }
   ```

5. Import the components and icons from the package's root:

   ```tsx
   import { Badge, Button, ButtonLink, Card, CardContent, ChevronDownIcon } from "@basis/ui";
   ```

6. Name `.fixtures/` in the app's `.gitignore`. It holds the records `basis records export` writes for fixture mode,
   which hold client data and are never committed. In an app made from the template, `vp run sync` writes the
   `.gitignore` and the drift check keeps it.

`vp build` writes `dist/`, with a `.br` and a `.gz` beside each built file, as [Serving the
build](#serving-the-build) says.

To confirm the setup, run `vp check`, `vp test` and `vp build`. The built `dist/index.html` holds the head script, in
a `<script>` before `</head>`.

## Looking things up: `vp run docs`

`vp run docs` prints the docs of the `@basis/ui` and `@basis/ui/analytics` the app has installed, so what it says is true of
the code the app runs. They come from this README and from `@basis/ui/catalogue.json`, the catalogue of everything the
two packages export, which is read from their source and checked against it in every release; and, for the app's own
API, from its `openapi.json` and its generated client.

```sh
vp run docs                        # the pages, the modules, and each family's main component
vp run docs Select                 # one component: what it is for, when to use it, what goes with it, its props and an example
vp run docs numberText             # a hook or function, with its signature; a type, with its fields; or a module, such as dates
vp run docs ApiError               # a class: its properties, how it is made, its methods and an example
vp run docs testing                # @basis/ui/testing's helpers, each with what it is for
vp run docs icons                  # every icon, by group, an older name in brackets after the one it stands for
vp run docs ArrowUpDownIcon        # one icon, by its name or an older one: that it exists, and how to import it
vp run docs api                    # the operations in the app's openapi.json: id, method, path and summary
vp run docs api/list_trades        # one operation: parameters, body, responses, and the client's hook and mocks
vp run docs --search "date range"  # whatever holds every word: names, purposes, props, sections, icons, operations
vp run docs ui/calling-the-api     # a section of this README; calling-the-api alone finds it too
vp run docs "Writing a fixture"    # a section or subsection by its heading
vp run docs Select --json          # any of the above as JSON
```

A component lists the props it declares and the ones it takes from Base UI, each with its type and its whole
description, with their defaults, and the element whose props it also takes, such as a `<div>`'s; and, under "In a
test", the role and accessible name of each control it renders, as a test queries it, `checkbox "Select {rowLabel}"`,
`{braces}` standing for the prop or value the name is made from, or the text a `status` line or an `alert` holds. A
type lists its fields the same way, and a class its properties, with their types, the constructor where an app makes
one, and its methods. `vp run docs` ends with the test helpers of `@basis/ui/testing`, and a module with few functions
lists each with what it is for. An operation lists its parameters, its request body's and each success's schema one level down,
a `$ref` by its name with each enum it names spelled out, and each error by its schema's name; then the generated
client's hook, request function, types and mock handlers for it, as far as `src/api/generated/` holds them.

A search reads each entry's name, what it is for and when to use it, its own props' names and descriptions, each
section and subsection of the READMEs, each icon's names and each operation's summary, and ranks a match in a name
first, then in a prop's name, a heading, what an entry is for, and last in other text. A result found through a prop
shows that prop, and a page the line that holds the words. Icons it finds are named in one line after the other
results. A name the docs do not have, or a search nothing matches, fails with the closest things they have: the
nearest icons for a name ending in `Icon`, else the entries whose names hold it or are a few letters from it, and the
page that mentions it most.

The catalogue, as JSON, holds for each module what it is for; for each component its family, what it is for, when to
use it (`use`) and what goes with it (`with`), its props with their types, docs and defaults, its variants, and one
example for each family, which compiles in an app set up as this README says, and the controls it renders
(`controls`: each `role`, `name` and `note`, and `holding` for a name that is the element's text); each hook, function,
class and constant with its signature, a class with its `properties`, `construct` and `methods`; each type that any of those names, with its fields; and the icons, by name in `icons` and by group
in `iconGroups`, each with lucide's name for it and its older names. An agent that cannot run the task reads the file.

## Starting the app

`BasisApp` is the app: it signs the user in, then renders the router's routes inside the providers every app shares.
An app's entry point and router are these two files:

```tsx
// src/router.ts
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routes.ts";

const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

export { router };
```

```tsx
// src/main.tsx
import "./styles.css";
import { BasisApp } from "@basis/ui";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { router } from "./router.ts";
import { signIn } from "./sign-in.ts";

const root = document.querySelector("#root");
if (root === null) {
  throw new Error("index.html has no #root element for the app to render into.");
}
createRoot(root).render(
  <StrictMode>
    <BasisApp router={router} signIn={signIn} />
  </StrictMode>,
);
```

`BasisApp` takes:

| Prop                | What it is                                                                                                                                                              |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `router`            | The app's TanStack Router. Its routes render once the user is known.                                                                                                    |
| `signIn`            | The sign-in adapter: `windowsSignIn()` in production, `anonymousSignIn()` for an app with no sign-in, or `fakeSignIn()` in tests and development ([Sign-in](#sign-in)). |
| `telemetry`         | Where errors, events and timings go; `consoleTelemetry` by default.                                                                                                     |
| `queryClient`       | The TanStack Query client, for a test that reads its cache; one from `createQueryClient()` by default.                                                                  |
| `preferencesDomain` | The parent domain the firm's apps share, such as `apps.example.com`. None by default, so the user's choice is this app's alone.                                         |

Inside it, in order: the telemetry, the query client, the toasts (`Toaster`), an error boundary round the whole app,
the signed-in session, and the router. It keeps the page in the user's mode, density, motion and theme as they change
them (`followPreferences`), and gives `apiFetch` the adapter's token, so every request carries the user's JWT.

- **Preferences.** The user's mode, density, motion and theme live in the `basis-ui-preferences` cookie, which the user
  menu writes and the head script reads before the first paint. A first visit, before the user has chosen, starts in the app's
  declared defaults where it declares them, on the root element of its `index.html`, in the cookie's form: `<html
  lang="en" data-default-preferences="dark.comfortable.full.ink">` starts dark, comfortable, with full motion, in
  Ink, the one theme. A part left out, as in `"dark"`, is the library's default, and so is a part it does not know,
  such as a theme no longer shipped: a cookie or an `index.html` that still names `default`, `desk`, `high-contrast`
  or `editorial` shows Ink. They are in the HTML rather than a
  prop of `BasisApp` so that the head script applies them before the first paint, with no flash and nothing written
  from the app's code; the user's own choice, once made, wins. Without `preferencesDomain` the cookie is the app's
  alone. With it, as `<BasisApp preferencesDomain="apps.example.com" ...>`, the cookie sits on that domain, so a choice
  made in one app holds in every app under it, and a page left open in another app follows: at once through the cookie
  store's change event on a page served over HTTPS, and otherwise when the user comes back to the page. A choice the
  app kept for itself before is moved onto the domain. On a host outside the domain, such as `localhost` in
  development, the cookie stays the app's alone, since the browser would refuse it. Give the same domain in every app.
  An app without it, on a host under another's domain, is sent that app's shared cookie too; the cookie it keeps for
  itself ends in `.host`, as `dark.compact.full.ink.host`, and is read first, so its own choice holds.

- **Queries.** `createQueryClient()` keeps data fresh for 30 seconds and retries a query twice, but only after a
  network failure, a `NetworkError` that `fetch` itself threw, or a 502, 503 or 504, which basis's contract says may pass; a 4xx, a 500 or a response its schema
  refused shows at once. A mutation retries twice only after a `keys-unavailable` 503, which basis answers before any
  handler runs; after any other failure the write may have happened, so it is the user's to repeat.
- **Routes.** Unless the router sets its own, `BasisApp` gives it an error component, which shows the error on an
  `ErrorAlert` with "Try again", and a not-found page that links to `/`.
- **Session.** `useSession()` returns `{ user, signIn, signOut }`, and `useUser()` the user alone, or `null`.
  `signIn()` and `signOut()` go through the adapter, then drop every cached response, which was the last user's, and
  ask again for what the page shows. Each time the user becomes another user or nobody, the shell raises
  `basis:sessionchange` on `window`, `sessionChangeEvent`, with `{ userId }` as its detail, for whatever holds a
  user's data outside the query cache.
- **Roles.** A `User` holds `roles`, the token's, empty for an adapter whose tokens hold none. A role decides what a
  page shows, `useUser()?.roles.includes("trader")`; the API stays the judge of what the user may do, and refuses
  what the user may not, whatever the page shows.
- **Sign-in problems.** A query or mutation that fails with a 401 of type `invalid-token` means the session has ended:
  `BasisApp` signs the user out through the adapter and raises a toast, "Your session has expired", whose "Sign in"
  signs them in again. One of type `sign-in-required` raises a toast that asks the user to sign in. A failed mutation
  raises that toast instead of its error toast. A `keys-unavailable` 503 is retried, as above, and never signs the
  user out.
- **Telemetry.** `useTelemetry()` returns `{ error, event, timing }`. `BasisApp` reports each error its boundary, the
  router or a failed query or mutation meets, with a `source` attribute (`render`, `route`, `query`, `mutation`,
  `sign-in`), each error nothing else caught, in an event handler or a timer (`page`) or a promise nobody awaited
  (`unhandled-rejection`), and each navigation's time as `navigation`. A collector that throws is written to the
  console and goes no further, so it never stops a toast or a sign-out. An app reports its own: `useTelemetry().event("position.booked",
  { book })`. The firm's collector will be a `Telemetry` of its own; `consoleTelemetry` writes to the console.

## Sign-in

The firm's apps sign in with Windows authentication: the browser signs the user in to a token endpoint with their
Windows account, the endpoint answers with a JWT that holds the user's name and roles, the app keeps the token in
the browser's local storage, and every API request carries it as `Authorization: Bearer`, so the firm's backends
share one sign-in. `windowsSignIn` is that adapter. The template's `src/sign-in.ts` picks it in production, and
`fakeSignIn()` in `vp dev` and in a fixture build, which have no endpoint to sign in at:

```ts
// src/sign-in.ts
import { fakeSignIn, windowsSignIn } from "@basis/ui";
import type { SignIn } from "@basis/ui";

/** The firm's token endpoint, which signs the browser in with the user's Windows account. */
const tokenUrl = "https://sign-in.example.com/token";

const signIn: SignIn =
  import.meta.env.DEV || import.meta.env.MODE === "fixtures"
    ? fakeSignIn()
    : windowsSignIn({ tokenUrl });

export { signIn };
```

The bundler drops `fakeSignIn` from a production build, and `vp run verify`'s build stage fails, with an `ERROR` line
that ends in the fix, on an app whose production build would still sign users in with it: its development key is
public, so a token it signs proves nothing.

| Option             | What it is                                                                                                            |
| ------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `tokenUrl`         | The endpoint. The request goes with `credentials: "include"`, so the browser answers its Negotiate or NTLM challenge. |
| `method`           | `GET` by default, or `POST`.                                                                                          |
| `tokenField`       | The field of a JSON answer that holds the token, tried before `token` and `access_token`.                             |
| `claims`           | The claims' names for the user's `id`, `name`, `email` and `roles`: `sub`, `name`, `email` and `roles` by default.    |
| `storageKey`       | The local storage key the token is kept under, `basis-ui-token` by default.                                           |
| `renewBefore`      | How many seconds before the token's `exp` it is renewed, 300 by default.                                              |
| `fetch`, `storage` | The `fetch` the endpoint is asked with and the storage the token is kept in, for a test; the browser's by default.    |

What the endpoint must answer: a 200 whose body is the token as text, or JSON holding it (`{ "token": "..." }`,
`{ "access_token": "..." }`, or under `tokenField`); a 401 or a 403 when it will not sign the user in. A token is a
JWT whose payload names the user by the `id` claim; its signature is never checked here, since the API checks it.
The endpoint may be on another origin of the firm's, which then allows the app's origin with credentials.

How it behaves:

- A reload, or another tab of the app, signs in at once from the stored token. `token()` answers it until
  `renewBefore` seconds before it expires, then asks the endpoint again, once for however many requests wait; a token
  with no `exp` is kept until an API refuses it.
- An API that answers `invalid-token` means the stored token is no longer good: the adapter drops it and signs in
  again without a word to the user, and the request is sent once more. Only when the endpoint itself refuses does the
  shell say the session has ended, "Your session has expired", with a "Sign in again" action.
- The user menu offers no sign-out, since the adapter would sign the user in again at once (`offersSignOut: false`).
- The token in local storage is readable by any script on the page, which is why the lint refuses inline HTML
  (`react/no-danger`) and an app loads no third-party script.

A role decides what a page shows, `useUser()?.roles.includes("trader")`; the API stays the judge of what the user may
do. A test of a page that reads roles signs in a user who has them:

```ts
renderApp(routeTree, "/limits", {
  signIn: fakeSignIn({ user: { id: "a.head", name: "A Head", roles: ["desk-head"] } }),
});
```

### Porting to the firm's sign-in

In the order a port meets them, each set in the app's `src/sign-in.ts`, or once for every app in `defaultClaims`:

1. `tokenUrl`, the firm's endpoint, and `method` if it takes a `POST`.
2. The answer's form: text needs nothing; JSON needs `tokenField` unless the token is under `token` or `access_token`.
3. The claims' names: `claims: { id, name, email, roles }` for any the firm's tokens name otherwise, such as
   `{ id: "upn", roles: "groups" }`. A roles claim may be a list or one string.
4. `renewBefore`, if the firm's tokens live less than ten minutes.
5. Each API's `BASIS_IDENTITY__ISSUER`, `BASIS_IDENTITY__AUDIENCE` and keys, which are the API's to set, so that it
   accepts the firm's tokens.

### Other adapters

A sign-in adapter is an object, `{ currentUser, token, signIn, signOut }`, with `offersSignIn`, `offersSignOut` and
`renew` optional: `currentUser()` resolves the signed-in `User` (`{ id, name, email?, roles }`) or `null`, and
`BasisApp` shows nothing of the app until it does; `token()` resolves the JWT for the next request, or `null`;
`signIn()` signs in a user who is anonymous or whose session ended, and may leave the page for the sign-in system's;
`signOut()` ends the session; `renew(refused)` drops a token an API answered `invalid-token` to and resolves `true` to
have the request sent once more. An adapter that throws `SessionEndedError` has the shell answer it as an ended
session. The shell calls each through the adapter, so one written as a class keeps its `this`.

`fakeSignIn({ user, issuer, audience, claims })` signs in `user` at once (a placeholder user by default, `null` for an
anonymous one, whom `signIn()` signs in as the placeholder user) and signs each token, its `roles` among the claims,
with the development key basis publishes, so a basis API on a developer's desktop, such as `basis dev`'s, accepts it
when `issuer` and `audience` match its `BASIS_IDENTITY__ISSUER` and `BASIS_IDENTITY__AUDIENCE` (`basis-development`
by default). Every other API refuses it.

An app with no sign-in system, such as a ctzd dashboard, passes `anonymousSignIn()`: every user is anonymous, requests
carry no token, and the adapter's `offersSignIn: false` tells the shell never to ask anyone to sign in. If an API answers
`sign-in-required` or `invalid-token` anyway, the shell says the page can't load, with no sign-in button, and reports
why through telemetry: the API's route must allow anonymous users.

## Calling the API

The client is generated by orval from the app's `openapi.json`, the pinned copy of its API's document, into
`src/api/generated`, which no one edits. Copy the document and generate the client with `vp run client-pull`:

```sh
vp run client-pull ../positions-api v1.4.0                         # from a clone of the API repo, at a tag
vp run client-pull https://positions.example/api/openapi.json      # from a deployed API
vp run client-pull                                                 # regenerate from the openapi.json already here
```

`vp dev` runs the app in fixture mode, with no API, as [Running the app in fixture mode](#running-the-app-in-fixture-mode)
says. To run it against a live API instead, such as `basis dev`'s on the desktop, set `BASIS_API_URL` to its address,
as in `BASIS_API_URL=http://127.0.0.1:8000 vp dev`: the preset sends `/api` to it with the prefix removed, as the
ingress does, `fakeSignIn()`'s tokens sign the user in, and fixture mode is off.

`vp run client-check`, which `vp run verify` runs as its client stage, fails when `src/api/generated` is not what
`openapi.json` generates, one line for each file. Its fix is `vp run client-pull`, which keeps the repo's `openapi.json`
when the client cannot be generated from the copy it pulls. `vp run verify` also checks each fixture in `fixtures/`
against `openapi.json`, as `vp dev` does, so one the document has left behind fails, and type-checks the whole app with
the installed TypeScript's `tsc --noEmit`, the generated client included, since `vp check` lints around it, as
[Checking the app](#checking-the-app-vp-run-verify) says. `@basis/ui/orval` exports `basisOrval()`, the
configuration both tasks use, from spike 0.2: a Zod 4 schema for each model, which drops fields it does not know, a
TanStack Query v5 hook for each operation, with every response parsed by its schema, and MSW handlers for each
operation and status. Two settings never change: `zod.strict` stays off, since it would make every response refuse a
new field, and `override.zod.schemaExtension` is never set, since it is the one path on which orval calls TypeScript's
compiler API, which TypeScript 7 does not have.

Code outside `src/api` imports the client through two files of the app's own, which re-export the generated ones:

```ts
// src/api/client.ts
/* oxlint-disable oxc/no-barrel-file -- the generated client's whole surface, which changes on every pull. */
export * from "./generated/client.ts";
export * from "./generated/model/index.ts";
```

```ts
// src/api/mocks.ts: the MSW handlers, for tests and fixture mode
// oxlint-disable-next-line oxc/no-barrel-file -- the generated handlers, which change on every pull.
export * from "./generated/client.msw.ts";
```

The preset's lint keeps feature code on them: outside `src/api`, `axios` and any import of `api/generated` fail with the
import to use instead, and everywhere, `src/api` included, so do `fetch` (also as `globalThis.fetch`),
`XMLHttpRequest`, `WebSocket`, `EventSource` and `navigator.sendBeacon`; a value that changes is polled through the
operation's hook with `refetchInterval`.

Those two comments are the only ones an app may write to turn a check off. `basis/no-suppressions` refuses any other
`oxlint-disable` or `eslint-disable` comment, which only `oxc/no-barrel-file` in `src/api` passes, and every
`@ts-expect-error`, `@ts-ignore` and `@ts-nocheck`: fix what the rule or the compiler reports instead, and parse a
value of unknown shape with a zod schema. A comment that turns off every rule hides from the lint as well, so
`vp run verify` reads every comment in `src/` for them, as the parser gives them, and `vp run review` counts them. A
directive on any line of a block comment counts, since TypeScript reads one there.

A hook returns the response as `{ data, status, headers }`, so a component reads `query.data.data`; a 204, a 205, or any
response with an empty body has `data` undefined, whatever its content type. Its error is typed as what the client throws:
an `ApiError` holding the API's problem details, of any status, not only those the operation declares, a body that is
not problem details, such as an ingress's error page, read as one with the response's status; or another `Error`, a
`NetworkError` or a response its schema refused. Narrow it with `isApiError` before reading `error.problem`, or with
`isApiError(error, httpStatus.conflict)` to tell one status apart, its `status` then typed as that status; `httpStatus`
names the statuses basis answers with (`badRequest`, `unauthorized`, `forbidden`, `notFound`, `conflict`,
`contentTooLarge`, `unprocessableContent`, `internalServerError`, `badGateway`, `serviceUnavailable` and
`gatewayTimeout`), so no status is a number with no name. Read a 422's fields with `fieldErrors`. Show it with
`ErrorAlert`, which renders nothing while there is no error:

```tsx
import { ErrorAlert } from "@basis/ui";
import { useGetPositions } from "#api/client.ts";

const positions = useGetPositions();

<ErrorAlert
  error={positions.error}
  onRetry={() => {
    positions.refetch().catch(reportError);
  }}
/>;
```

`ErrorAlert` shows the problem's title, its detail, each field a 422 names (`legs[0].price: Must be positive`) and the
request's reference, and words of its own for a lost connection or a response that broke its schema. Only a `NetworkError` is a lost
connection: a `TypeError` thrown by the page's own code, in a `select`, is shown as "Something went wrong" with its
message, and is never retried. A failed
mutation raises a toast of the same words through `toastError`, unless the mutation says otherwise, as a form that puts
the errors on its fields does:

```ts
useCreatePosition({ mutation: { meta: { errorToast: false } } });
```

An `ErrorAlert` offers one way forward at most: `onRetry`'s "Try again", for a failure that may pass, or `action`, a
`{ label, onClick }` of the page's own, for a refusal that asking again would only repeat, drawn as the same button
under the API's title and detail as it wrote them. The type takes one or the other, never both:

```tsx
import { ErrorAlert, httpStatus, isApiError } from "@basis/ui";

<ErrorAlert
  error={amending.error}
  action={
    isApiError(amending.error, httpStatus.conflict)
      ? { label: "Load the latest version", onClick: loadLatest }
      : undefined
  }
/>;
```

A form's 409 is worked through in [A stale version](#a-stale-version). `describeError(error)` gives the same words,
`{ title, detail, fields, reference }`, for a display that is not an alert, such as a row's reason in a list.

A dataset route, one whose success lists Arrow, is generated to ask for Arrow, and its hook's data is a `Blob` of the
Arrow IPC stream. A `Blob` has arrived whole, so a grid of a large table loads it through `arrowResponse` instead, with
the route's URL from the generated client, and `@basis/ui/analytics`'s `useDataset` streams it, showing the first rows long
before the last arrive:

```ts
const trades = useDataset(
  "trades",
  async ({ signal }) => arrowResponse(getTradesUrl(), { signal }),
  {
    primaryKey: "trade_id",
  },
);
```

Inside `BasisApp`, `arrowResponse` goes through the shell as a generated hook does: a network failure or a 502, 503 or
504, `keys-unavailable` among them, is asked again twice with the query client's backoff, the last failure is reported
to telemetry (`source: "request"`, with the URL as `request`), and a sign-in problem is answered as a query's is.
When the signed-in user becomes another user or nobody, the shell raises `basis:sessionchange` on `window`, its detail
`{ userId }` (`null` for nobody), and `@basis/ui/analytics`'s provider drops every dataset and view it holds, so one user's
rows are never shown to the next.

In tests, MSW stands in for the API: `basisPlugins()` serves its service worker's script in `vp dev` and `vp test`
only, and `mockApi` from `@basis/ui/testing` starts it, or MSW's Node server where there is no browser, as [Testing the
app](#testing-the-app) shows, in Chromium and in a Node DOM alike.

## Starting a page from an operation: `vp run new`

`vp run new` writes a page from an operation in `openapi.json`, so an agent starts from code that passes the app's
checks rather than from a blank file:

```sh
vp run new table positions --operation list_positions   # a DataTable of the rows a GET answers
vp run new page bond --operation bond --path '/bonds/$security'   # a card of the fields a GET answers
vp run new form new-trade --operation book_trade        # a form for the body an operation takes
```

Each writes four things: `src/pages/NAME.tsx`; its test, `src/pages/NAME.test.ts`, written with `@basis/ui/testing`
and served the fixture's body by the generated client's handler; `fixtures/NAME.json`, whose body the schema accepts,
unless a fixture in `fixtures/` answers the operation with a 2xx already, whose body the test then takes and whose path
parameters the page opens at, so a page of a bond opens at a committed bond's fixture rather than a placeholder, and a
fixture written by hand unblocks a schema no example can be made from; and the route in `src/routes.ts`, `/NAME` with a
segment for each path parameter, as `/bond/$security`, or the path `--path` gives, as `/bonds/$security`, which names
each of the operation's path parameters, its page loaded with `lazyRouteComponent`, added to the root's own children. A
route with no parameter, which the sidebar lists, takes a plain icon of its kind, `TableIcon`, `InfoIcon` or
`SquarePenIcon`, with a comment that `vp run docs icons` lists the others. The
router gives a parameter as text, so the page passes it to the hook as the API declares it: a number through
`Number(...)`, a choice through a function that names the choices, and text as it is. Each page is a `Page`, titled by
NAME. A table has a column for each field of a row, and a page a line for each field, each number shown by the display
format the API declares, through `displayFormats`, a page's in a `DescriptionList`, and a date or an instant through
`DateTime`. A label is the schema's `title` as written, as `CUSIP`, unless it is only the name in Title Case, as
Pydantic writes `Security Id`, when it is made from the name with identifiers and codes in capitals, `Security ID`. A
table's test finds the first row by a cell no other row shows, so it passes on a fixture whose rows share a desk. A
table's `getRowId` is a function, `rowKey`, that reads the row's primary key, with a comment that names the property
and why: the path parameter of the GET that reads one row, as `trade_id` for `GET /trades/{trade_id}` beside
`GET /trades`; else a required `id`; else the required `<model>_id`, as a `Trade`'s `trade_id`; else the one required
field whose name says it is an identifier. With none, it reads every identifier together, as a position's book and
security, or the whole row, which its comment says to replace with the row's key. A page of one record is titled, and
its breadcrumb named, with the record's key from the loaded record, `Trade 12`, and the route's value until it loads,
and its test finds that heading. A form has a field for each value the body takes, on `@basis/ui`'s form fields: an amount
in `FormAmountField`, a rate, by a `pct` or `bps` display format or, with none, a name `rate`, `yield` or `coupon`,
in `FormAmountField` with `rateSuffixes`, typed `4.25%` or `425bp`, a Treasury price in 32nds, which `x-basis-format`'s `price32` or `format: price32` declares or, with neither, a name
that says 32nds, as `price_32nds` or `px32`, in `FormPrice32Field`, a plain `price` being a decimal one, a
date in `FormDateField`, a time of day, `format: time`, in `FormTimeField` with its seconds, a choice in
`FormSelectField`, a list of an enum's values in `FormMultiSelectField`, a flag in `FormCheckboxField`, text in
`FormTextField`, and text of several lines, a `maxLength` over 200 or, with none, a name ending in notes, comment or
remarks, in `FormTextareaField`, each `optional` or `nullable` as the body declares it; its schema is the generated
one, a field left empty that the body may leave out is not sent, a 422 lands on the fields it names, and a success
raises a toast. A table and a page show a list of choices as text, its values joined by commas. A field that holds an
object or a list of anything but an enum's values, and a flag the body does not require, is left out, and the page's
opening comment names it. A field's `description` in the API's document is not its help text: it is written for the
API's clients, as "a fraction: 0.0425 is 4.25%" of a field the form types in percent, and OpenAPI has no mark of text
for the user. It stands in a JSX comment above the field instead; give the field a `description` where the user
needs one. A form's test sends what its fixture of success holds on the success's handler, and, where
the operation declares a 422, a second test answers with the 422 fixture's problem, or one made from the schema, on
`get<Operation>MockHandler422` and finds its first error on the page. Where `fixtures/` holds only a refusal of the
request, it writes the success beside it and gives the refusal its own body as `request.body_match`, so fixture mode
answers that body with the refusal and any other with the success. A form's test finds each field within the form, so a field whose label is the page's title,
as a page `settle` with a field `settle`, is not taken for the form. A form imports `@tanstack/react-form`, which the template holds; in an app without it, the next steps name
`vp add @tanstack/react-form`.

A form for a PATCH or a PUT at a path with a parameter, as `PATCH /trades/{trade_id}`, changes a record, so it opens
on it: the page reads the record with the GET at the same path, else the GET that answers the same schema and takes the
same path parameters, shows it through `QueryState`, and keys the form by the record's version, so a newer one opens a
new form. Each field the record holds by the same name and kind starts at its value; a field the record lacks, as an
amendment's reason, starts empty. A required field the body names `version`, `etag` or `revision`, which the record
holds by the same name, has no input: the schema leaves it out with `.omit`, and the form sends it back as it read it,
so the API refuses a change made on an older version. The page and its breadcrumb name the record by its key, as
`Amend trade 12`. Its test answers the GET with the fixture of the record, `fixtures/NAME-current.json` unless a
fixture in `fixtures/` answers the GET at that path already, types only the fields the record left empty, and expects
the record's values, its version among them, in what it sends. An operation that no GET reads fails with one line:

```text
ERROR operation set_desk_limit (PUT /desks/{desk_id}/limit) changes one record, and openapi.json has no GET at /desks/{desk_id}/limit, or one that answers a DeskLimit, that reads it, so its form cannot open on the record: add that GET to the API, or write the form by hand.
```

Then it prints what to run next:

```text
Wrote src/pages/positions.tsx, src/pages/positions.test.ts and fixtures/positions.json, and added the route /positions to src/routes.ts.
Next, run:
  vp run verify
  vp run shot /positions
```

It never overwrites a file: run it again with `--force` to replace the page, its test and its fixture. An operation the
document lacks fails with the closest ids it has, and one a scaffold cannot make that kind of page from, such as a
table of one object, a dataset route, whose rows are parallax's grid's, or an operation that requires query parameters,
fails with what to do instead. `vp run budget` weighs the new route with the others, held to the largest budget the app
gives until it has one of its own.

## Running the app in fixture mode

`vp dev` runs the app with no API. MSW's service worker answers every request under `/api`, from three sources in this
order:

1. **Records** in `.fixtures/`: exchanges with a real API, which `basis records export` writes. They hold client data,
   so the app's `.gitignore` names `.fixtures/`, and a record is never committed.
2. **Fixtures** in `fixtures/`: synthetic responses the app writes and commits, in the same format as a record.
3. **orval's generated handlers**, one for each operation, which answer with made-up data.

The first record or fixture whose method, path and query match the request answers: the records first, then the
fixtures, each folder's files in the order of their names, subfolders included. A fixture that names a part of the
request's JSON body as `request.body_match`, such as `{"face": 250000000}`, answers only a request whose body holds each
of its keys with an equal value, and wins over a fixture of the same request without one, whatever their names' order:
so one `POST /trades` fixture can answer a booked trade, and another the desk's 422 for the ticket over the limit. A
request that neither holds goes to orval's handlers, except a request for
Arrow: orval's handlers make random bytes, not Arrow, so fixture mode answers it with a `501` problem of type
`fixture-missing`, which says to add a fixture, as it does a request nothing answers.

The app writes no code for it. In `vp dev`, the preset's plugin rewrites `index.html` so that a script starts the
worker, with the fixtures it read and the handlers in `src/api/generated/client.msw.ts`, before the app's entry module
runs. `vp build` and `vp test` leave the page alone, and `BASIS_API_URL` turns fixture mode off.

`vp build --mode fixtures` builds the app in fixture mode, for a demonstration or a desktop with no API to call: static
files that any server serves, whose `/api` MSW's service worker answers from the fixtures in `fixtures/`, then orval's
handlers, as `vp dev` does. MSW's worker script goes beside the page, and the files fixtures' `body_file` names under
`__basis/fixture-body/`. The records in `.fixtures/` hold client data and are never built in. The build needs an
absolute `base`, `/` unless `vite.config.ts` or `--base` says otherwise.

Fixture mode needs a service worker, which the browser gives only a secure page: one served over HTTPS, or from
`localhost`. A page opened over plain HTTP by another name, such as `vp dev --host` reached as `http://devbox:28765`,
says "Fixture mode could not start" and names the address to open instead, and runs none of the app's code.

`vp dev` serves each app on a port of its own, from 20000 to 29999, derived from the app's folder: the same port on
every run, and another in another git worktree, so worktrees running at once never collide. If another program holds
the port, Vite takes the next free one. `vp dev --port 5173`, or `server.port` in `vite.config.ts`, chooses one. It
prints the address and what answers `/api`:

```text
  ➜  Local:   http://localhost:28765/
  ➜  Fixture mode: /api is answered by 0 records in .fixtures/, then 5 fixtures in fixtures/, then orval's generated handlers. Set BASIS_API_URL to call a live API instead.
```

In the browser's console, each answer is a telemetry event, `fixture.answered`, written by `consoleTelemetry`, whose
`source` is `record`, `fixture`, `generated` or `none`, and whose `file` names the record or fixture:

```text
[telemetry] event fixture-mode.started {fixtures: 5, generated: 7, records: 0}
[telemetry] event fixture.answered {request: GET /bonds/US91282CRF04, source: fixture, status: 200, file: fixtures/bond-US91282CRF04.json}
```

Commit a fixture for each request a page makes. orval's made-up data passes the response's schema but rarely looks like
the API's: names are random letters and amounts random numbers. (orval 8.46 picks an enum's value from `Object.values`
of its Zod schema, which is no value of it; `vp run client-pull` rewrites those picks to the enum's `options`.)

### Writing a fixture

A fixture is one JSON file holding one exchange, and an app commits one for each request its pages make:

```json
{
  "format": "basis-ui-fixture/1",
  "operation_id": "bond",
  "recorded_at": "2026-11-07T12:00:00Z",
  "request": { "method": "GET", "path": "/bonds/US91282CRF04" },
  "response": {
    "status": 200,
    "media_type": "application/json",
    "body": {
      "security_id": "US91282CRF04",
      "coupon_rate": 0.04125,
      "convention": "30/360",
      "frequency": 2,
      "issued": "2026-05-15",
      "maturity": "2036-05-15"
    }
  }
}
```

`vp run fixtures new OPERATION` writes one, `fixtures/OPERATION.json`, with a body the schema accepts: the schema's
examples where it gives them, and the smallest values of each field's type, format and pattern otherwise.
`vp run fixtures new OPERATION --status 404` writes `fixtures/OPERATION-404.json`, a problem details body whose type and
title come from the response's description, at another path parameter than the success's, so both answer. It never
overwrites a file but with `--force`. Replace the made-up values with ones that look like the API's.

A problem is a fixture too: a `404` with `"media_type": "application/problem+json"` and the problem as its body. A
dataset route's fixture holds an Arrow IPC stream, in base64, as `body_base64`, with `"media_type":
"application/vnd.apache.arrow.stream"`: write the table with apache-arrow's `tableToIPC(table, "stream")`, or pyarrow's
`ipc.new_stream`, with the column types basis's contract gives a dataset (`date32` for a date, `float64` for a
number, and so on), and encode the bytes in base64.

A body too large for base64 in JSON, such as a generated table of 1,000,000 rows, is a file beside the fixture, named by
`body_file` from the fixture's folder, which fixture mode streams, so `useDataset` shows its first rows before the
last arrive:

```json
"response": { "status": 200, "media_type": "application/vnd.apache.arrow.stream", "body_file": "generated/trades.arrows" }
```

The file stays in the fixture's folder or below it. Keep a large one in `fixtures/generated/`, which the framework's
`.gitignore` keeps out of git, as `"body_file": "generated/trades.arrows"`, and write it with a task of the app's own; `vp dev` and `vp run verify` name a fixture whose file is missing.
`vp dev` serves the files at `__basis/fixture-body/`, under the app's base, and a build in fixture mode copies them there. In a
Node DOM (`BASIS_TEST_DOM=node`), `checkRoutes` cannot read one, and its route fails with the reason.

`vp run fixtures show NAME` prints what a fixture's body holds, so a page's test asserts what the data says without a
script to decode it: its columns and their types, its row count and its first five rows, of an Arrow body, from
`body_base64` or `body_file`, or a JSON list, or the one list a page of results holds, as `{"data": [...]}`; any other
body is printed as JSON. NAME is the file in `fixtures/`, with or without `.json`, or the operation's id, which names
its fixture in `fixtures/` before a record of it in `.fixtures/`. `--sum
COLUMN --by COLUMN[,COLUMN]` adds a column for each group, exactly, largest first, with the rows in each and the total;
`--distinct COLUMN` lists a column's values with how many rows hold each, or with `--by` each group's; `--rows N`
shows more of the first rows, or none.

```text
$ vp run fixtures show positions.json --sum market_value --by desk --rows 0
fixtures/positions.json answers GET /positions with 200: an Arrow stream, 1,000 rows of 9 columns.

Columns:
  position_id   Int32
  desk          Utf8
  market_value  Float64
  ...

market_value summed by desk, 4 groups, largest first:
  desk     rows      market_value
  Agency    256     6,622,433,125
  Credit    259     6,461,948,125
  Rates     254   6,458,085,312.5
  Munis     231     6,058,518,125
  Total   1,000  25,600,984,687.5
```

When `vp dev` starts, and whenever a file in `fixtures/` or `.fixtures/`, or `openapi.json`, changes, every file is
checked and the page reloads. Each problem is one `ERROR` line in the terminal, ending with its fix, and the page shows
them over itself until they are fixed:

```text
ERROR fixtures/bond.json: GET /api/bonds/US91282CRF04 is not operation bond, which is GET /bonds/{security}, and a path leaves out /api; correct it by the record format in @basis/ui's README, under Running the app in fixture mode, or delete it.
```

A file must be in the record format below, name an operation in `openapi.json`, have that operation's method and a
path its template matches, and, when it has a body, a media type the operation declares for its status and a body
that status's schema accepts, read as the generated client reads it: each field it declares checked, and a field it
does not declare passing. A `body_match` must name fields the operation's request body declares, with values its
schema accepts, and a `body` beside it must hold them. `vp run fixtures check`, which `vp run verify` runs, checks every
file in `fixtures/`. A dataset route's success must be Arrow, since the generated client asks a dataset route only for
Arrow.

### The record format

One file holds one exchange, as one JSON object:

| Member                 | Holds                                                                                                                                                                 |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `format`               | `"basis-ui-fixture/1"`, the format and its version                                                                                                                    |
| `operation_id`         | The operation's id in the API's document, such as `bond`                                                                                                              |
| `recorded_at`          | When the API answered, or when a fixture was written, with its offset: `2026-11-06T14:30:00Z`                                                                         |
| `request.method`       | `GET`, `POST`, `PUT`, `PATCH` or `DELETE`                                                                                                                             |
| `request.path`         | The path as the request's URL holds it, percent-encoded, without `/api`: `/bonds/US91282CRF04`                                                                        |
| `request.query`        | Optional. Each query key with its values in the URL's order: `{"security": ["A", "B"]}` for `?security=A&security=B`. None, or `{}`, is no query                      |
| `request.body`         | Optional. The request's JSON body, kept for reading; fixture mode does not match on it                                                                                |
| `request.body_match`   | Optional. A part of the request's JSON body, such as `{"face": 250000000}`: the fixture answers only a body that holds each key with an equal value                   |
| `response.status`      | 200 to 599                                                                                                                                                            |
| `response.headers`     | Optional. The headers that matter to a UI, by lower-case name, such as `www-authenticate`, `x-request-id`, `vary`, `location` and `retry-after`                       |
| `response.media_type`  | The body's media type, with no parameters; absent when there is no body                                                                                               |
| `response.body`        | A JSON body, under a JSON media type such as `application/json` or `application/problem+json`                                                                         |
| `response.body_base64` | Any other body, such as an Arrow IPC stream, in base64 (RFC 4648, section 4); a response has `body`, `body_base64` or neither, and 204, 205 and 304 never have a body |

A record never holds the bearer token. A request keeps no headers; a response refuses `authorization`,
`proxy-authorization`, `cookie` and `set-cookie`, as well as `content-type`, which is `media_type`, and the
transport's `content-length`, `content-encoding`, `transfer-encoding`, `connection` and `keep-alive`; and no string
anywhere in a record may hold a JWT, nor may a key, the path, `operation_id`, or the bytes of `body_base64`. Every
object refuses a member the table does not name.

The format's JSON Schema ships as `@basis/ui/fixture-record.schema.json`, and basis tests `basis records export`
against it. A change that refuses a record the format accepted before is a new version, `basis-ui-fixture/2`.

### Fixture mode in tests

Tests never read `.fixtures/`, whose records differ from one desktop to the next. `@basis/ui/fixtures` exports what a
test needs to run pages on the committed fixtures: `loadFixtureFiles(source, files)`, which parses files as fixture
mode does, in the order of their names, with an `ERROR` line for each problem, and `fixtureHandlers({ records,
fixtures, generated, telemetry })`, the handler that answers in fixture mode's order. A test support module loads
`fixtures/` with `import.meta.glob("../fixtures/**/*.json", { eager: true, import: "default" })` and adds the handler to
`mockApi`'s.

## Testing the app

An app's tests run in headless Chromium (`vp test`), and on a machine with no browser in a Node DOM, happy-dom
(`BASIS_TEST_DOM=node vp test`, or `test: await basisTest({ browser: false })`). Write them with `@basis/ui/testing`,
which works in both: Testing Library's `render`, `screen`, `within`, `waitFor` and `userEvent`, `renderApp` for the app
at an address, `workbookFile` for an Excel workbook to upload, `mockApi` for the API, which starts MSW's service worker
in Chromium and its Node server otherwise, `fixtureBody` for a committed fixture's body to answer it with,
`checkRoutes` for every route on the app's fixtures, and `expectAccessible` for axe's check of what a test rendered.
`findBy...` and `waitFor` wait up to 3 seconds, not Testing Library's one, and a test has 15 seconds in either DOM, so
a page's first render on a slow machine does not fail a test that is right.

`mockApi`'s `requests` lists each request the app made to `/api` since the last `reset`: its method, its path without
`/api`, its query and its body, parsed as JSON, each read before the request was answered. So "the button sends this"
is one assertion once the page shows the answer:

```ts
expect(api.requests).toContainEqual({
  body: { face: 5_000_000 },
  method: "POST",
  path: "/trades",
  query: {},
});
```

`vp run docs testing` lists every helper `@basis/ui/testing` exports, with what each is for, and `vp run docs mockApi`
prints one with an example. A test finds a component's controls by their roles and the names the component gives them,
which `vp run docs NAME` lists under "In a test", such as a DataTable's `checkbox "Select {rowLabel}"`; a test in
`@basis/ui` renders each and finds every name its docs list, so the names hold. A failed call's error is an `ApiError`
of `status` and `problem`, which `vp run docs ApiError` prints with an example of narrowing an unknown error, and
`vp run fixtures show NAME --sum COLUMN --by COLUMN` gives the totals a page of a fixture should show.

A request to `/api` that no handler takes is answered `501`, and fails the test that made it once it ends:

```text
ERROR mockApi has no handler for GET /api/positions?desk=US, so it was answered 501: answer each request the test makes, with mockApi(handler) or api.use(handler), such as the generated client's get<Operation>MockHandler from #api/mocks.ts.
```

```ts
import { mockApi, renderApp, screen } from "@basis/ui/testing";
import { afterAll, afterEach, expect, test } from "vite-plus/test";

import { getConventionsMockHandler } from "#api/mocks.ts";
import { routeTree } from "#routes.ts";

const api = await mockApi(getConventionsMockHandler([{ convention: "ACT/365F", year_days: 365 }]));
afterEach(() => {
  api.reset();
});
afterAll(async () => {
  await api.close();
});

test("the conventions page lists each convention", async () => {
  renderApp(routeTree, "/");
  expect(await screen.findByRole("cell", { name: "ACT/365F" })).toBeTruthy();
});
```

A toast is a `dialog` to `getByRole`, as Base UI makes it: a screen reader announces the toasts from their region,
"Notifications", a polite live region, and a `priority: "high"` one as an alert, while each toast is a dialog that is
not modal, named by its title, for the user who moves into it with F6 to reach its buttons. So a test finds a dialog
by its name, `screen.getByRole("dialog", { name: "Book trade" })`, and asserts that one is closed by its name too,
`expect(screen.queryByRole("dialog", { name: "Book trade" })).toBeNull()`, never by `getByRole("dialog")` alone,
which a toast raised meanwhile also answers. It finds a toast within the region:
`within(screen.getByRole("region", { name: "Notifications" })).getByRole("dialog", { name: "Trade booked" })`.

A test that needs a real browser, for layout, focus or pixels, goes in a file named `*.browser.test.ts`, or
`*.browser.test.tsx` when it holds JSX, which may use Vitest's browser API (`vitest-browser-react`, `expect.element`)
and which the Node run leaves out; both run in Chromium. The lint refuses that API in every other test, with the fix in
its message. Every other file with no JSX in it is named `.ts`, and the lint says so of a `.tsx` one. A test sets up,
acts and asserts in one body, so the lint holds no test to a number of statements, as it holds a page's functions. Under a Node DOM, parallax's charts and grids render their text
alternative, not pixels.

### A dataset from its fixture: `fixtureBody`

A page on an Arrow dataset is tested on the rows the app's committed fixture holds, the ones `vp dev` shows.
`fixtureBody(name)` reads the fixture in `fixtures/` by its file's name, as fixture mode reads it, and gives its body
as a Blob of its media type, for the generated client's handler of the route, `get<Operation>MockHandler`:

```ts
import { fixtureBody, mockApi } from "@basis/ui/testing";

import { getCouponsMockHandler, getPositionsMockHandler } from "#api/mocks.ts";

const api = await mockApi(
  getCouponsMockHandler(await fixtureBody("bond-US91282CRF04-coupons.json")),
  getPositionsMockHandler(await fixtureBody("positions.json")),
);
```

A fixture's `body_base64` is read in Chromium and in a Node DOM alike. Its `body_file`, which `vp dev` serves, is read
only in Chromium, so a test that needs one is named `*.browser.test.ts`, as a test of a parallax grid is, which draws
on a canvas. A name no fixture has, a body file in a Node DOM, and a test run without `basisTest()`'s setup each fail
with an `ERROR` line:

```text
ERROR fixtureBody found no fixture position.json: name a file in fixtures/ by its name, such as positions.json, trades.json.
ERROR fixtureBody reads fixtures/trades.json's body_file only in Chromium, where vp dev serves it: name the test *.browser.test.ts, or *.browser.test.tsx if it holds JSX, or hold the body in the fixture as body_base64.
```

### Every route on its fixtures: `checkRoutes`

`checkRoutes(routeTree)` makes one test for each route of the router. Each test renders the route in `BasisApp`, its
requests answered from `fixtures/` as `vp dev`'s fixture mode answers them. It needs no browser.

A route's test proves that its page opens on the app's fixtures: every request it makes as it opens is answered by a
fixture, and nothing fails, raises an error toast, logs an error, keeps loading or breaks axe's rules. It does not read
the page's content, so a page that shows the wrong figures passes, and it presses nothing, so a form's submit, a
dialog or a second tab is not under test. A test of the app's own, with `renderApp` and `mockApi`, checks what the page
shows and what a button sends. The template's `src/routes.test.ts` is the whole file:

```ts
import { checkRoutes } from "@basis/ui/testing";

import { routeTree } from "#routes.ts";

checkRoutes(routeTree);
```

A route's test fails with one `ERROR` line, naming the page and ending with the fix, for each of these:

```text
ERROR /trades: No fixture or generated handler answers GET /trades: add a fixture of it to fixtures/, or run vp run client-pull if the API has gained the route.
ERROR /positions: GET /positions?desk=US was answered by orval's generated handler, whose made-up data proves nothing about the page: run vp run fixtures new positions, then make its request GET /positions?desk=US, as the page asks, with values like the API's.
ERROR /books/$book: takes a parameter no fixture in fixtures/ gives, so its page was never opened: add a fixture of a request its page makes, or name a sample in checkRoutes' params, as checkRoutes(routeTree, { params: { "/books/$book": { name: "VALUE" } } }).
ERROR /bonds/US0000000000: reported an error from its query /bonds/US0000000000, the API answered 404 No bond has that ISIN (No bond has the ISIN US0000000000.): answer the request with a fixture that succeeds, or name another sample in checkRoutes' params.
ERROR /boom: reported an error from its route, whose error component caught it, Error: The page broke.: fix the code that threw.
ERROR /toast: raised an error toast as it opened, "Something went wrong: The save failed.": a page opens without one, so answer what it asks with a fixture that succeeds, or fix the code that raised it.
ERROR /logs: wrote an error to the console, "The widget Positions failed to draw.": fix what logged it, since a page that works logs none.
ERROR /forever: was still loading after 10 s, with the query /forever in flight: answer each request the page makes with a fixture, or end what keeps it loading.
ERROR /list: axe list at ul, <ul><p>Positions</p></ul>: <ul> and <ol> must only directly contain <li>, <script> or <template> elements (…): fix all of the following: List element has direct children that are not allowed: p
```

The first is a request nothing answers, in fixture mode's words. The second is a request only orval's generated handlers
answered: `vp dev` shows their made-up data, but a route's test fails on it, since a page that opens on it proves
nothing. The third is a route with a parameter and no sample, below. The next two are errors reported to telemetry: a
failed query or mutation, or what a route's error component or the error boundary caught. Then come an error toast
raised with `toastError`, an error written to the console, a page still loading after 10 seconds, and an axe
violation. A page counts as loaded once its route has resolved and no query or mutation has been in flight for 100 ms.
A file in `fixtures/` that fixture mode cannot read fails a test of its own, with the fixtures check's lines.

A route with a parameter, such as `/bonds/$security`, opens at a sample taken from a fixture of a `GET` that answers
with a 2xx, the first in file order. That is the first fixture whose path the route matches, such as
`GET /bonds/US91282CRF04`. Failing that, it is the first whose operation in `openapi.json` takes path parameters with
the route's names: `vp run new` names a route's parameters after its operation's, so its
`/bond-terms/$security` opens at the `security` of `GET /bonds/{security}`. Failing a `GET`, it is the first fixture
of another method answered with a 2xx whose operation takes them, so the form `vp run new form` writes at
`/book-trade/$deskId` opens at the desk of its own fixture of `POST /desks/{desk_id}/trades`. Name a sample where no
fixture gives one, or to choose another:

```ts
checkRoutes(routeTree, { params: { "/books/$book": { book: "RATES" } } });
```

A route with no sample fails, with the line above. A route whose page cannot be opened in a test at all is named in
`skip`, with the reason, which the skipped test's name shows; `skip` refuses a route that is not the router's, a reason
that is empty, and a route that has a sample, which is checked instead:

```ts
checkRoutes(routeTree, {
  skip: { "/admin/$tenant": "Opens only for a tenant the sign-in gives, which no fixture holds." },
});
```

`signIn` sets the user, as `renderApp`'s does.

Once every route's test has run, each `GET` fixture in `fixtures/` that no page asked for as it opened is one `WARNING`
line in the tests' output, which fails nothing, since another test may ask for it. It goes to the terminal's stderr,
past the reporter, so it shows on a passing run whatever the reporter, Vitest's `minimal` among them, which an agent's
run picks and which hides a passing test's console; `vp run verify` passes it on to its own stderr:

```text
WARNING fixtures/bond-US0000000000.json: no route's page asked for GET /bonds/US0000000000 as it opened: delete it if no test asks for it either, or keep it for the test that does.
```

Both build the router from the route tree on a memory history. `router` gives them the app's own options, as its
`router.ts` gives `createRouter`, so that a `context`, a `basepath` or a search serializer is under test; a function
of the query client `BasisApp` holds makes them for a context that carries it, as a loader that fills
`context.queryClient` needs:

```ts
checkRoutes(routeTree, { router: (queryClient) => ({ context: { queryClient } }) });
renderApp(routeTree, "/desk/", { router: { basepath: "/desk" } });
```

What a route's test does not cover: what loads outside the router and the query client, such as a parallax dataset
through `useDataset`, whose failure shows on its grid and is not reported to telemetry; what fails after the page has
been still for 100 ms, such as a request a timer starts; the page as drawn, its layout, colours and canvases, which
`vp run shot` and a `*.browser.test.ts` see; and the sign-in adapter the app ships, since it runs under
`anonymousSignIn()` unless `signIn` says otherwise.

`expectAccessible(container?)` runs the same axe check in any test. With no argument it checks the whole document, as
after `renderApp`. With an element, such as the `container` that `render` returns, it checks only what is inside it,
and leaves out `region`, since a component rendered alone sits in no landmark.

```tsx
const { container } = render(<TradeForm />);
await expectAccessible(container);
```

The check is `vp run shot`'s: WCAG 2.2 at A and AA and axe's best practices, with Base UI's four exceptions. Some
rules are left out in a test, in Chromium as in a Node DOM, so a test gives the same verdict with or without a
browser:

- **Rules that measure the drawn page**, which needs its layout and the app's stylesheet: `color-contrast`,
  `link-in-text-block`, `target-size` and `scrollable-region-focusable`.
- **Rules that read index.html**, which a test does not load: `document-title`, `html-has-lang`, `html-lang-valid`,
  `html-xml-lang-mismatch`, `meta-refresh`, `meta-viewport` and `meta-viewport-large`.

What a test does check is names, labels, roles, ARIA, landmarks, headings, lists, tables, ids and focus. A Node DOM
also has no stylesheet, so it reads an element that a class such as `hidden` would hide as shown. `vp run shot` checks
the rest on the page as drawn.

## Checking the app: `vp run verify`

`vp run verify` is the one command to run after a change. It first formats each of the app's files that `vp fmt` would
rewrite, as `vp check --fix` does, and says so in one line, as `Formatted 3 files: src/pages/bond.tsx, src/routes.ts
and src/sign-in.ts.`, written to stderr under `--json`. It then runs every check, each stage to its end whatever an
earlier one found, and prints one summary: a line for each stage, and under it one `ERROR` line for each failure, with
its file and line where the tool gives them, its rule, and its fix. In CI, where `CI` is set or Azure Pipelines sets
`TF_BUILD`, and with `--no-format`, it writes nothing, and a file not formatted fails the lint stage with the fix,
`vp check --fix`. It formats only when the lint stage runs. The stages, in order:

| Stage          | What it checks                                                                                             |
| -------------- | ---------------------------------------------------------------------------------------------------------- |
| `sync`         | the framework's files against the installed `@basis/ui`, as `vp run sync --check`, in an app that has them |
| `client`       | `src/api/generated` against `openapi.json`, as `vp run client-check`                                       |
| `fixtures`     | each fixture in `fixtures/` against `openapi.json`                                                         |
| `config`       | `vite.config.ts`, `tsconfig.json`, `src/styles.css` and `package.json`'s dependencies                      |
| `lint`         | formatting, which verify has done unless in CI or `--no-format`, and the lint's rules                      |
| `types`        | `tsc --noEmit` on the whole app, the generated client included                                             |
| `tests`        | `vp test`, in Chromium unless the app runs with no browser                                                 |
| `build`        | `vp build`, which fails on what only the React Compiler or the bundler finds                               |
| `budget`       | each route of the app against its budget, as `vp run budget`                                               |
| `suppressions` | the comments that turn a check off, read from every file's comments                                        |

```sh
$ vp run verify
ok    sync            0.0 s
ok    client          0.4 s
ok    fixtures        0.0 s
ok    config          0.0 s
FAIL  lint            1.4 s
ERROR src/pages/positions.tsx:2: `debugger` statement is not allowed (eslint(no-debugger)): Remove the debugger statement.
FAIL  types           0.4 s
ERROR src/pages/positions.tsx:9: Type 'string' is not assignable to type 'number' (TS2322): make the code agree with the types the compiler names, ...
ok    tests          13.4 s
...
ERROR vp run verify failed 2 of 10 stages, lint and types: fix each ERROR line above, then run vp run verify --stage lint --stage types to check them again.
```

A stock lint rule's line ends in Oxlint's own help, which for some rules says "Consider …" or names a web page; for the
rules agents meet most, the lint stage ends it in the preset's own fix instead, in this framework's terms. A
`typescript(no-unsafe-*)` line on a value typed `error` follows from a type error, which the `types` stage reports:
fix that first, and the line goes with it.

```text
ERROR src/pages/import.tsx:40: Unexpected `await` inside a loop (eslint(no-await-in-loop)): run them through eachLimited from @basis/ui/utils, ...
ERROR src/pages/bond.tsx:12: Unsafe call of a(n) `error` type typed value (typescript(no-unsafe-call)): its type is `error`, which a type error left: fix the TS error the types stage reports in this file first, ...
```

`--stage NAME`, given once for each, runs those stages alone, in their order. `--json` prints the report instead, as
one line, the one that starts with `{`, of the type `VerifyReport` that `@basis/ui/preset` exports:

```ts
interface VerifyReport {
  ok: boolean;
  stages: {
    name:
      | "sync"
      | "client"
      | "fixtures"
      | "config"
      | "lint"
      | "types"
      | "tests"
      | "build"
      | "budget"
      | "suppressions";
    ok: boolean;
    ms: number;
    errors: {
      file: string | null;
      line: number | null;
      rule: string | null;
      message: string;
      fix: string;
    }[];
  }[];
}
```

`file`, `line` and `rule` are `null` where none is known, as for a route over its budget. When every stage runs and
passes on a commit with nothing uncommitted, verify records it for `vp run review`. The commit hook runs `vp staged`,
then the stages that take seconds, `vp run verify --no-format --stage sync --stage config --stage lint --stage types
--stage suppressions`, and the push hook all of them, with `--no-format`: what a hook checks is what is committed, so it
writes nothing, and a file left unformatted fails with `vp check --fix` as its fix. An app ctzd writes, which holds none
of the framework's files, has nothing for the `sync` stage to check; its configuration is still checked. `vp run
check-full`, verify's former name, says so and runs it.

### Verify's log

Each run appends to `basis-verify-log.jsonl` in the clone's git folder, as `git rev-parse --git-dir` names it, so it is
never committed: one line for the run, then one for each failure, with the run's time, the time it finished.

```text
{"kind":"run","time":"2026-12-04T14:30:00.000Z","ok":false,"stages":[{"name":"lint","ok":false,"ms":1400}]}
{"kind":"failure","time":"2026-12-04T14:30:00.000Z","stage":"lint","rule":"eslint(no-debugger)","file":"src/a.ts","line":2,"message":"`debugger` statement is not allowed"}
```

`message` is the failure's reason, without its fix. An app outside a git clone keeps no log, and a log that cannot be
written is left unwritten: writing it never fails or slows a run. `vp run verify --log` summarises it, a row for each
stage and rule with the number of runs it failed in, under the runs logged and how many passed; `--log --json` prints
the summary as one line, `{"failures":[{"rule","runs","stage"}],"passed","runs"}`.

## Upgrading: `vp run upgrade`

`vp run upgrade` moves `@basis/ui`, and `@basis/parallax` where the app has it, to the latest release, the one the
feed tags `latest`; `vp run upgrade VERSION`, such as `vp run upgrade 0.4.0`, to that one. The two always move to one
version. It refuses a working tree with changes not committed, so commit or stash them first, and then:

1. installs the new version, pinned exactly, with `vp add`;
2. prints the changelog's entries after the installed version;
3. runs `vp run sync`, which writes the framework's files from the new version;
4. runs the codemods the releases in between ship, oldest first, each a change to the app's own code that a program
   can make, and prints each line it changes;
5. runs `vp run verify`;
6. prints a summary: what it did, and each "What to do:" of the entries, which is left to the app.

`vp run upgrade --dry-run` prints all of it, the codemods' changes included, and changes nothing: it installs the new
version in a temporary folder of its own, with the app's `.npmrc`, to read its changelog and codemods.

```sh
$ vp run upgrade --dry-run
Dry run, which changes nothing: @basis/ui 0.1.0 is installed, and vp run upgrade 0.2.0 would move @basis/ui and @basis/parallax to 0.2.0.

What changed, from @basis/ui 0.2.0's CHANGELOG.md:

## 0.2.0 - 2026-12-01

- ...

What vp run upgrade 0.2.0 would do:
  1. vp add --save-exact @basis/ui@0.2.0 @basis/parallax@0.2.0
  2. vp run sync, which writes the framework's files from 0.2.0
  3. codemod 0.2.0/fetch-rule-name, which renames eslint/no-restricted-globals to basis/no-fetch in the comments that turn it off, changes:
          src/report.ts
              1 - // oxlint-disable-next-line eslint/no-restricted-globals
              1 + // oxlint-disable-next-line basis/no-fetch
  4. vp run verify
...
Run vp run upgrade 0.2.0 to upgrade.
```

When verify fails after an upgrade, the new version is installed and its codemods have run: fix what verify reports,
then commit `package.json`, the lockfile and the changed files together. `vp run upgrade` moves only forward; to go
back, revert the upgrade's commit.

## The framework's files: `vp run sync`

`vp run sync` writes the files every app made from the template shares, from the installed `@basis/ui`:
`.gitattributes`, `.gitignore`, `pnpm-workspace.yaml`, the hooks in `.vite-hooks/`, `CLAUDE.md`, the skills in
`.agents/skills/` and their copies in `.claude/skills/`, and basis-ui's block of `AGENTS.md`, and the framework's
lines of `src/styles.css`, `tsconfig.json` and a missing `vite.config.ts`. Each file opens with a line saying basis-ui
manages it. `vp run sync --check`, verify's first stage, fails with one `ERROR` line for each that differs, so a
change one needs is made in `@basis/ui`, where every app gets it. Sync keeps, and names, an app's own file at one of
those paths and a file with changes git has not committed. The `Dockerfile`, `Caddyfile` and `.dockerignore` are the
app's own, as [Serving the build](#serving-the-build) says.

## The desktop's setup: `vp run doctor`

`vp run doctor` checks what the app's tasks need of the machine, and prints a line for each check that passes and an
`ERROR` line, with its fix, for each that fails: the Node that runs the tasks, against what Vite+ and `@basis/ui`
need; the certificate `NODE_EXTRA_CA_CERTS` names, and one request to the registry the app installs from, through
`HTTPS_PROXY` when one is set; git, the clone, and that git runs Vite+'s hooks; that the installed packages are the
ones `package.json` pins; that Playwright's Chromium starts; and `BASIS_API_URL` when it is set. Run it after
installing, and whenever a task fails in a way its own `ERROR` line does not explain.

## A pull request's summary: `vp run review`

`vp run review` prints, as Markdown to paste into a pull request, the commit `vp run verify` passed on, the versions of
`@basis/ui` and `@basis/ui/analytics`, the API's operations the change adds, removes or changes, the generated client's
diff, and the count of comments that turn a check off, against the branch the pull request merges into: `origin/main`,
or `vp run review BRANCH`. A reviewer judges those and the pages' screenshots rather than every line. Where verify's
log holds runs, it adds how many failed on the way: those after the last run that passed before the commit's time, up
to the run that passed on it.

## Using the components

A component's look comes from its props, `variant` and `size`, never from `className`. `className` places a component:
margin, width, and flex or grid placement. The lint rule `shadcn/no-restyle` rejects any other class, and its error
names the component's variants and sizes and `vp run docs NAME`, which shows each. When no variant fits, the variant is added to `@basis/ui` in a basis-ui pull
request, never restyled in the app. `@basis/ui` exports no `*Variants` helpers, so no plain element can take a
component's classes either.

A link that looks like a button is a `ButtonLink`, which takes Button's `variant` and `size` and stays a link, since
`Button`'s `render` prop swaps its element but keeps the button role. With `render`, `ButtonLink` becomes the router's
link component, such as TanStack Router's `Link`, which renders an `<a>` of its own:

```tsx
import { ButtonLink } from "@basis/ui";

<ButtonLink href="/trades" variant="outline">
  View trades
</ButtonLink>;

<ButtonLink render={<Link to="/trades" />} variant="outline">
  View trades
</ButtonLink>;
```

A link in text, such as a CUSIP in a table's cell, is a `TextLink`, in the theme's look for one: the primary colour,
underlined, with the focus outline every control has. It takes the router's `Link` through `render` too, which keeps
`to` and `params` typed. The router's `Link` renders a plain `<a>`, so the lint refuses a colour or a decoration on it,
as `text-primary underline`, and its `ERROR` line names `TextLink` and `ButtonLink`; a class that only places it, as
`mt-2`, passes.

```tsx
import { TextLink } from "@basis/ui";

<TextLink render={<Link to="/bonds/$security" params={{ security: row.cusip }} />}>
  {row.cusip}
</TextLink>;
```

shadcn's Radix examples write `asChild` for this, which no component here takes: the lint's `basis/no-as-child` says to
pass the element through `render` instead. Each component's props type is exported beside it, named for it, as
`ButtonProps`, for a component that wraps one or passes its props on.

An app's components are React 19's, built by the React Compiler, which memoises each component and value itself, and
the lint refuses the APIs that made obsolete, each with an `ERROR` line naming the form to write:

| Refused                                                       | Write instead                                                                          |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `forwardRef`                                                  | `ref` as a prop of the function component, `function NameInput({ ref, ...props })`     |
| `memo`, `useMemo`, `useCallback`                              | the component, value or function as it is; a value made once, `useState(() => init())` |
| `useContext(Ctx)`                                             | `use(Ctx)`, which may also be called inside a condition                                |
| `<Ctx.Provider value={...}>`                                  | `<Ctx value={...}>`                                                                    |
| `import React from "react"`, `import * as React from "react"` | the names used, `import { use, useState } from "react"`                                |

`basis/no-obsolete-react` refuses them imported, re-exported or read off React, as `React.memo`, and
`basis/no-context-provider` refuses `<Ctx.Provider>`, but where the tag's name is imported from Base UI, whose
`Tooltip.Provider` is a component. A value made once for the component's life, `const [value] = useState(() =>
init())`, has no setter, so `react/hook-use-state` is off in an app.

With `render` on any other component, put the rendered element's text inside it, as in
`<Badge render={<a href="/trades">Trades</a>} />`, which is where `jsx-a11y/control-has-associated-label` looks for
it.

`style` may set CSS variables and nothing else, and a class reads the variable: `style={{ "--fill": "40%" }}` with the
class `w-(--fill)`. `@basis/ui`'s types let `style` take a variable.

The density sets the spacing unit, 3 px in compact, the default, and 4 px in comfortable, so a page's own gaps and
paddings, such as `gap-4` or `p-6`, shrink by a quarter in the compact density. The controls take lengths of their own
for each density, in whole pixels, which no app sets. Button's `xs`, `sm`, default and `lg` are 24, 26, 28 and 30 px tall
in the compact density and 24, 28, 32 and 36 in the comfortable, and Input, Select and Toggle take the same heights;
an icon beside `text-sm` is 14 px in the compact density and 16 in the comfortable, never shorter than the capitals
beside it. A page's own control-sized element, such as a toolbar's spacer, reads them as variables:
`h-(--control-md-height)`, `px-(--control-md-inset)`, `size-(--control-md-icon)` and `gap-(--control-md-gap)`, for
the sizes `xs`, `sm`, `md` and `lg`.

Every input takes Select's two sizes, `size="sm"` for a dense row and the default: `Input`, `InputGroup`,
`AmountInput`, `Price32Input`, `TimeInput`, `AsOfDatePicker`, `DatePicker`, `NumberField`, `ComboboxInput`,
`EntityPicker` and `SecurityPicker`, and
the form fields, beside `Select`, `NativeSelect`, `MultiSelect`, `DateRangePicker`, `MonthPicker` and `TreeSelect`'s
triggers; each stands as tall as a select of its size, so a filter row lines up.

The components keep WCAG 2.2's 24 px minimum target in either density: no control is shorter, and those that can be,
such as Button's `xs`, carry `min-h-target` and `min-w-target`. A control drawn smaller
than that, such as Checkbox's box, Switch's track or Slider's thumb, is a 24 px target with its shape drawn inside it,
so it keeps shadcn's look.

### Choosing

A long list stays fast: `Combobox` draws at most 100 items unless its `limit` says otherwise, and once it reaches them
a line under the list says "Showing the first 100. Type to narrow them."; `EntityPicker` and `SecurityPicker`, on it,
do the same with an API's results. A `Select` cannot be typed into, so past 100 `items` it reports one `ERROR` line to
telemetry that names `Combobox`. A list longer than its cap is a reason to filter, not to scroll.

`MultiSelect` chooses several of a short list the page holds, such as books: give it `options`, each a value and its
words, and a `noun` for the count. Its trigger names the one choice, counts several, "3 of 8 books", or says "All
books"; its list opens with "Select all", which chooses every option and, chosen again, clears them, and stays open
as options are chosen. `onValueChange` gets the values in the options' order. Its list is its own to open and close
unless the page holds it, with `open` and `onOpenChange`, as `Select`'s is. `NumberField` is Base UI's number field,
a count stepped by its buttons, the arrow keys or the wheel within `min` and `max`; an amount a user types, with `1.5m`
or `25bp`, is `AmountInput`'s. `Toolbar` is a row of actions, `ToolbarButton`s, ghost and small unless set, in
`ToolbarGroup`s between `ToolbarSeparator`s: Tab reaches it once and the arrow keys move along it.

A choice keeps its type: `RadioGroup`, `ToggleGroup`, `Tabs`, `Slider`, and the radio groups of `DropdownMenu`,
`ContextMenu` and `Menubar` take one value type, as `Select` does, so `value`, `defaultValue` and `onValueChange`
agree, where Base UI's own props take any value. A group given a `Side` hands `onValueChange` a `Side`, an item typed
`<RadioGroupItem<Side> value="hold" />` does not compile, a `Slider` given a number hands back a number and given two
a list, and `Tabs` hands `null` too, when no tab it could open is left:

```tsx
import { DropdownMenuRadioGroup, DropdownMenuRadioItem } from "@basis/ui";
import { useState } from "react";

type Density = "comfortable" | "compact";
const [density, setDensity] = useState<Density>("comfortable");

<DropdownMenuRadioGroup value={density} onValueChange={setDensity}>
  <DropdownMenuRadioItem value="comfortable">Comfortable</DropdownMenuRadioItem>
  <DropdownMenuRadioItem value="compact">Compact</DropdownMenuRadioItem>
</DropdownMenuRadioGroup>;
```

`Tree` chooses a node of a hierarchy, such as a book under its desk: its `nodes` are `TreeNode`s, each a value unique
in the tree, its words and its children. It is the WAI-ARIA tree view: Up and Down move a row, Home and End to the
ends, Right expands a branch or moves into it, Left collapses it or moves to its parent, and Enter or Space chooses;
`selectable="leaves"` makes a branch expand where a leaf is chosen. A screen reader hears where each row sits among
its parent's children, as "2 of 5", from its `aria-posinset` and `aria-setsize`. `TreeSelect` is the same tree in a popover from a
button that shows the chosen node's path, "Credit / Investment grade / Financials", for a form; it opens on the chosen
node with the branches above it expanded, and choosing closes it. With `clearable`, Clear under the tree empties it and
hands `onValueChange` `null`; without it, `onValueChange` is only ever handed a node, so its type never asks for
`null`.

### The theme's tokens

A plain element, such as a page's own panel, takes its colours from the theme's tokens, drawn whole: no class takes an
opacity modifier. A filled control hovered and pressed is `primary-hover` and `primary-active`, or
`secondary-hover` and `secondary-active`; a status's tint hovered is its `-subtle-hover`, and the outline of an alert
on it its `-edge`. The outline of a card or a popup is `ring-1 ring-edge`, the veil behind a dialog `bg-overlay`, a
control that is off `control-off` and a disabled field's fill `disabled`. A focus ring is an outline in the `ring`
colour, whose width and gap are the theme's: `focus-visible:outline-solid focus-visible:outline
focus-visible:outline-offset-(--focus-offset) focus-visible:outline-ring`. The scales are named for their use:
`duration-popup` and `duration-panel`, `z-raised`, `z-popup` and `z-notice` (the toasts), `rounded-pill`, `opacity-disabled`, and `shadow-sm`
and `shadow-md`.

On a plain element, and on an app's own components, `basis/theme-classes` refuses what would step outside the theme:
a `dark:` variant, since every token follows the mode; `!` for `!important`; a selector variant such as `[&>*]:`, which
styles elements no check sees; a filter such as `grayscale` or `brightness-50`; `black` and `white`, which are
`foreground` and `background`; a letter spacing, `tracking-*`, which the theme gives each text size and heading; and a
class built from a template string, which no check can read. `cn` from
`@basis/ui` chooses between whole classes, as `cn("tabular-nums", pnl < 0 && "text-loss")`. The rule follows a
`className` to where the file writes its classes, a constant, an object of classes looked up by a key, such as a
status's, or what a helper of the file returns, and reports a class there; classes from another module or from a
function's result are refused, since no check can read them, so write them in the file that uses them.

Text takes its look from the Typography components (`TypographyH1` to `TypographyH4`, `TypographyP`, `TypographyLead`,
`TypographyMuted`, `TypographyInlineCode` and `TypographyList`), never from classes on a plain element. `render`
changes a heading's level and keeps its look, as in `<TypographyH2 render={<h3>Risk</h3>} />`. Headings take the
theme's heading face, weight and letter spacing, `font-display`, `font-(--font-weight-heading)` and `tracking-heading`:
in Ink, Barlow at 600 with -0.018em tracking.
The titles of `Card`, `Dialog`, `AlertDialog`, `Sheet`,
`Drawer`, `Popover` and `Empty`, and `StatCard`'s figure, take the same face and weight, so a theme that gives headings
a look of its own gives it to them. `TypographyEyebrow` is the small label over a title, such as its desk or its kind,
in capitals at the theme's `tracking-caps`. In a `Table`, a column
of numbers takes `variant="numeric"` on its `TableHead` and each `TableCell`, which aligns it right in tabular figures.
Numeric cells use the theme’s `--font-num`, JetBrains Mono in Ink.

## Building a form

A form's state is TanStack Form's, its schema the one orval generates, and its fields `@basis/ui`'s: `FormTextField`,
`FormAmountField`, `FormDateField`, `FormSelectField`, `FormSecurityField` and `FormCheckboxField`, and
`FormTextareaField`, `FormRadioField`, `FormSwitchField`, `FormEntityField`, `FormMultiSelectField`,
`FormDateRangeField`, `FormMonthField`, `FormPrice32Field` and `FormTimeField`, each take `form.Field`'s field, a label
and a description, and draw the label, the control, the description and the field's errors, the schema's issues and
the API's details, once it has been touched, with `data-invalid` on the field and `aria-invalid` on its control, so an
invalid field is never told by colour alone. `submitTo` is the form's whole `onSubmitAsync`, from its schema and its
send: it parses the value once with the schema, hands the send the parsed value, and puts a 422's errors on the fields
of the schema's shape they name; any other failure, a 422 that names a field the form lacks among them, is the form's
own error, which an `ErrorAlert` above the button shows, with an action of the page's own for a refusal it can answer,
as [A stale version](#a-stale-version) does for a 409. A field loses the API's error once the user changes it, and
every field loses them once the form is submitted again, so a refused form is sent again whichever field changed, or
none, and the answer places its own errors; the schema's errors still stop a submit, and no page clears them itself:

```tsx
import {
  ErrorAlert,
  FormAmountField,
  FormTextField,
  UnsavedChangesGuard,
  amountSchema,
  errorsOnFields,
  submitTo,
} from "@basis/ui";
import { useForm, useSelector } from "@tanstack/react-form";
import { z } from "zod";

// The body's schema as orval generates it, here by hand, with the amount's own: in an app,
// `SettlementRequest.extend({ face: amountSchema() })`. Its shape names the fields a 422 may land on.
const isinLength = 12;
const settlementForm = z.object({
  security_id: z.string().length(isinLength),
  face: amountSchema(),
});
// Typed by the schema's input, so `face` holds an amount, which starts empty.
const empty: z.input<typeof settlementForm> = { face: null, security_id: "" };
const form = useForm({
  defaultValues: empty,
  validators: {
    onChange: settlementForm,
    onSubmitAsync: submitTo(settlementForm, async (data) => recording.mutateAsync({ data }), {
      message: "Not recorded.",
    }),
  },
});
const dirty = useSelector(
  form.store,
  (state) => state.isDirty && !state.isSubmitting && !state.isSubmitSuccessful,
);

<UnsavedChangesGuard when={dirty} />;
<form.Field name="security_id">
  {(field) => (
    <FormTextField field={field} label="ISIN" description="Twelve capital letters and digits." />
  )}
</form.Field>;
<form.Field name="face">
  {(field) => <FormAmountField field={field} label="Face amount" />}
</form.Field>;
<ErrorAlert
  error={errorsOnFields(recording.error, settlementForm) === undefined ? recording.error : null}
/>;
```

`FormDateField` holds the ISO 8601 text a generated schema declares, on `DatePicker`, or on `AsOfDatePicker` with
`asOf`; `FormAmountField` holds what `AmountInput` holds, which `amountSchema()` checks; `FormSelectField` takes its
`options` as values and words; `FormSecurityField` holds the chosen security's identifier, and finds the security for
an identifier the form opens on through its `search`. The rest bind one control each, holding what a generated schema
declares:

| Field                  | Control           | Holds                                                                         |
| ---------------------- | ----------------- | ----------------------------------------------------------------------------- |
| `FormTextareaField`    | `Textarea`        | text, `""` while empty                                                        |
| `FormRadioField`       | `RadioGroup`      | one of its `options`' values, as `FormSelectField` does                       |
| `FormSwitchField`      | `Switch`          | a `boolean`                                                                   |
| `FormEntityField`      | `EntityPicker`    | the chosen item's `itemValue`, `itemKey` unless set, found again by `find`    |
| `FormMultiSelectField` | `MultiSelect`     | an array of its `options`' values, `[]` while none is chosen                  |
| `FormDateRangeField`   | `DateRangePicker` | `{ start, end }`, each ISO 8601 text, as `DateRangeText` types it             |
| `FormMonthField`       | `MonthPicker`     | ISO 8601 text, `2026-10`, `""` once Clear empties it                          |
| `FormPrice32Field`     | `Price32Input`    | what `Price32Input` holds, which `price32Schema()` checks                     |
| `FormTimeField`        | `TimeInput`       | ISO 8601 text, `15:00`, or `15:00:30` with `seconds`, as `z.iso.time()` takes |

A required range has no empty value, so `FormDateRangeField`'s Clear leaves it as it was unless the field says
`optional` or `nullable`. `FormEntityField` takes the picker's `minLength`, the fewest characters it searches for, such
as `minLength={2}` for an API that refuses a shorter search, and says "Type at least 2 characters to search." until
then, so `search` never checks the length itself. Each puts the field's errors, the schema's and a 422's that `submitTo` places, under its
control. A field these do not cover is built from `Field`, `FieldLabel`, its control and `FieldError` the same way.

- **A field of the right type.** Each form field takes only a field that can hold what its control writes, so a wrong
  pairing does not compile. `FormTextField` writes any text, so a field of an enum, such as `"Buy" | "Sell"`, takes
  `FormSelectField`, whose `options` are the enum's values, written `as const` or from the schema's `options`.
  `FormAmountField` writes what `AmountInput` holds, unparsed text and `null` among it, so its field is
  `amountSchema()`'s, never a `z.number()`. `FormCheckboxField` writes `false` too, so its field holds a `boolean`:
  a box that must be ticked is `z.boolean().refine(Boolean)`, not `z.literal(true)`, and `FormSwitchField` the same.
  `FormMultiSelectField` writes a list of its options' values, so its field is an array of the enum, never the enum.
  `FormPrice32Field`, as `FormAmountField`, takes `price32Schema()`'s field, never a `z.number()`. `FieldBinding` is
  the type each binding's props share.
- **An empty field.** A required text, date, choice or security holds `""` while empty, and an amount `null`. A field
  the schema lets be empty says so as the schema does: `optional`, for `.optional()`, holds `undefined`, so the form
  submits no such key, and `nullable`, for `.nullable()` or `.nullish()`, holds `null`; `FormAmountField` takes
  `optional`, its `null` already serving `.nullable()`. The field's value type asks for it, so a field whose
  `defaultValues` may be `undefined` does not compile without `optional`:

  ```tsx
  import { useForm } from "@tanstack/react-form";

  const empty: { memo?: string | undefined; settles: string | null } = { settles: null };
  const form = useForm({ defaultValues: empty });

  <form.Field name="memo">
    {(field) => <FormTextField field={field} label="Memo" optional />}
  </form.Field>;
  <form.Field name="settles">
    {(field) => <FormDateField field={field} label="Settles" nullable />}
  </form.Field>;
  ```

- **Leaving with changes.** `UnsavedChangesGuard`, given `when`, asks before the page is left while it holds: a link,
  Back or a navigation the app makes opens a dialog, Stay on this page or Leave without saving, through TanStack
  Router's blocker, and closing the tab or reloading asks through the browser's own prompt. Turn it off while the form
  submits, so the page a success opens is not stopped.
- **Typed confirmation.** `TypedConfirmDialog` asks for a name to be typed, exactly, before an action that cannot be
  undone, such as deleting a book; its button stays off until the text matches, and the field starts empty each time
  it opens.

`FieldError` takes a schema's issues, the strings `fieldErrors` returns, and the lists TanStack Form types a form
validator's field errors as. `fieldErrors` names each field as TanStack Form does, such as `legs[0].price` for the
pointer `#/legs/0/price`, so its entries go straight to the fields; `fieldName` does the same for one path.

### A stale version

An API that guards a record with its version, as a trade's amendment names the version it amends, refuses a body that
names an older one with a 409, once someone else has changed the record since the form opened. The form holds the
version as one of its values, from the schema, without a field, so it sends the version it opened on. On a 409 its
`ErrorAlert` shows the API's words, with "Load the latest version", which loads the record again and resets the form
to it, so the next save sends the new version; a save that succeeds resets it to the record saved, so the next save
sends that one. A 422 still lands on its fields. The gallery's "A form that sends its version" runs this code and
tests it:

```tsx
import {
  Button,
  ErrorAlert,
  FieldGroup,
  FormPrice32Field,
  FormTimeField,
  QueryState,
  errorsOnFields,
  httpStatus,
  isApiError,
  price32Schema,
  submitTo,
} from "@basis/ui";
import type { FormFieldApi } from "@basis/ui";
import { useForm } from "@tanstack/react-form";
import type { ReactElement } from "react";
import type { z } from "zod";

import { TradeAmendment, useAmendTrade, useTrade } from "#api/client.ts";
import type { TradeDetail } from "#api/client.ts";

// The body's schema, with the price as FormPrice32Field holds it; `version` is a value the form holds and never shows.
const amendment = TradeAmendment.extend({ price: price32Schema() });

/** The form's values for `trade`: what it amends, and the version it amends. */
function amendmentOf(trade: TradeDetail): z.input<typeof amendment> {
  return { price: trade.price, settlement_time: trade.settlement_time, version: trade.version };
}

/** The price, typed in 32nds. */
function priceField(field: FormFieldApi<z.input<typeof amendment>["price"]>): ReactElement {
  return <FormPrice32Field field={field} label="Price" />;
}

/** The settlement time, in New York. */
function timeField(field: FormFieldApi<string>): ReactElement {
  return <FormTimeField field={field} label="Settlement time" />;
}

/** The form's failure in the API's words, a 422 on the fields aside, and after a 409 the latest version to load. */
function Refusal({
  error,
  onLoadLatest,
}: {
  readonly error: unknown;
  readonly onLoadLatest: () => void;
}): ReactElement {
  return (
    <ErrorAlert
      error={errorsOnFields(error, amendment) === undefined ? error : null}
      action={
        isApiError(error, httpStatus.conflict)
          ? { label: "Load the latest version", onClick: onLoadLatest }
          : undefined
      }
    />
  );
}

interface AmendTradeFormProps {
  /** The trade as the form opens on it. */
  readonly trade: TradeDetail;
  /** Loads the trade again, as it is now. */
  readonly loadLatest: () => Promise<TradeDetail | undefined>;
}

function AmendTradeForm({ trade, loadLatest }: AmendTradeFormProps): ReactElement {
  const amending = useAmendTrade({ mutation: { meta: { errorToast: false } } });
  const form = useForm({
    defaultValues: amendmentOf(trade),
    validators: {
      onChange: amendment,
      onSubmitAsync: submitTo(
        amendment,
        async (data) => {
          const saved = await amending.mutateAsync({ data, tradeId: trade.trade_id });
          form.reset(amendmentOf(saved.data));
        },
        { message: "The trade was not amended." },
      ),
    },
  });
  // On a 409, the trade as it is now, which the form opens on, so its next save sends the new version.
  const reload = async (): Promise<void> => {
    const latest = await loadLatest();
    if (latest !== undefined) {
      form.reset(amendmentOf(latest));
    }
    amending.reset();
  };
  return (
    <form
      noValidate
      aria-label="Amend trade"
      className="flex max-w-md flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit().catch(reportError);
      }}
    >
      <FieldGroup>
        <form.Field name="price">{priceField}</form.Field>
        <form.Field name="settlement_time">{timeField}</form.Field>
      </FieldGroup>
      <Refusal
        error={amending.error}
        onLoadLatest={() => {
          reload().catch(reportError);
        }}
      />
      <Button type="submit" className="self-start">
        Amend the trade
      </Button>
    </form>
  );
}

function AmendTrade({ tradeId }: { readonly tradeId: number }): ReactElement {
  const trade = useTrade(tradeId, { query: { select: (response) => response.data } });
  const loadLatest = async (): Promise<TradeDetail | undefined> => {
    const latest = await trade.refetch();
    return latest.data;
  };
  return (
    <QueryState query={trade}>
      {(opened) => <AmendTradeForm trade={opened} loadLatest={loadLatest} />}
    </QueryState>
  );
}
```

- **The version is the form's.** A refetch behind the form, as a window's focus starts once the data is 30 seconds
  old, moves a form the user has not touched to the newer record, version and all, as TanStack Form follows
  `defaultValues`, and leaves a touched one, and its version, as they were, so the user's edits are never replaced
  unseen and never sent as an amendment of a version they did not see. Never take the version from the query at send
  time, and never key the form by it, which would throw the user's edits away when a refetch brings a newer one.
- **One action.** The alert's action takes the place of "Try again", since sending the same version again would be
  refused again. `submitTo` leaves the 409 to the page: it is the form's own error, `message`, and the mutation's
  `error` holds the problem the alert reads.
- **Other refusals.** Any other status the page can answer goes the same way, by `isApiError(error, httpStatus.NAME)`
  and an `action` that says what it does; a refusal it cannot answer shows without one.

## Using overlays and menus

Dialog, Alert Dialog, Sheet, Drawer, Popover, Hover Card, Tooltip, Dropdown Menu, Context Menu, Menubar and Command
are shadcn's, on Base UI, and open, close, trap and return focus as Base UI does. A trigger renders as a Button through
`render`, and the trigger keeps its own text:

```tsx
import { Button, Dialog, DialogContent, DialogTitle, DialogTrigger } from "@basis/ui";

<Dialog>
  <DialogTrigger render={<Button variant="outline" />}>Edit position</DialogTrigger>
  <DialogContent>
    <DialogTitle>Edit position</DialogTitle>
  </DialogContent>
</Dialog>;
```

Where these differ from what shadcn's documentation leads one to expect:

- `AlertDialogAction` is a button that does not close the dialog. Control `open`, and close it in the action's handler
  once the action has run; `AlertDialogCancel` closes it.
- `Command` is built on Base UI's Autocomplete, not cmdk. An item matches when its `value`, or its text without its
  `CommandShortcut`, or one of its `keywords` contains the search, ignoring case and accents, and the list keeps its
  order rather than sorting by a fuzzy score. The search cannot be controlled from outside; `shouldFilter={false}`
  shows every item, for a list the app filters itself. `onSelect` receives the item's value. Put a `Command` inside a
  `CommandDialog` for the palette, and close the dialog in `onSelect`.
- A `ContextMenuTrigger` should hold something focusable, such as a row's button or link, so a keyboard user can open
  the menu with the context-menu key or Shift+F10.
- A `Tooltip` names nothing for assistive technology, so an icon-only trigger still takes an `aria-label`, and a
  `HoverCard`'s content must also be reachable by following its link: neither reaches touch or screen reader users.
- A `Drawer` takes no snap points: placing the panel at one needs arbitrary values the theme does not allow.

Overlays animate with a short fade and scale, or a short slide for Sheet and Drawer, and an Accordion's or a
Collapsible's content slides open and shut over 150 ms through the height Base UI measures, all of which stop under
`prefers-reduced-motion` and under the user's `motion` preference set to reduced. The veil behind a Dialog, an Alert
Dialog, a Sheet or a Drawer appears and goes at once, and only the popup over it moves, since a fade the size of the
screen is the whole screen redrawn every frame on a desktop drawn on the CPU. A Collapsible's content clips what overflows it, as the motion needs, so a focus ring at its edge
needs a little padding inside it.

## Laying out an app

`AppShell` is the layout of an app's pages: make it the root route's component, and give each route a `title`, an
`icon` and, optionally, a `group` in its `staticData`. It builds the sidebar of the app's pages (`AppSidebar`), each
under its group's heading, the groups in the order of their first pages, the breadcrumbs (`RouteBreadcrumbs`) and
Ctrl+K's command palette (`CommandPalette`) from them, names the environment in a banner (`EnvironmentBanner`), puts the
user menu (`UserMenu`: mode, density, motion, the theme once more than one ships, sign in and out) in the sidebar's
footer, and keeps the keyboard shortcuts, which a component declares with `useShortcut(keys, description, run)` and
`?` lists. A route with path parameters, such as `/bonds/$security`, keeps its breadcrumb but stays out of the sidebar
and the palette; `inNavigation: false` leaves any route out. The browser's tab takes the page's `title`, then the app's
`appName`, as "Positions · Workbench", or `appName` alone on a route with no title.

```tsx
const commands: readonly PaletteCommand[] = [
  {
    group: "Prices",
    icon: RefreshCwIcon,
    id: "refresh",
    keywords: ["reload", "marks"],
    label: "Refresh prices",
    run: refreshPrices,
    shortcut: "mod+shift+r",
  },
];
const rootRoute = createRootRoute({
  component: () => (
    <AppShell
      appName="Positions"
      environment="qa"
      commands={commands}
      header={<Badge variant="outline">Close of 6 Nov</Badge>}
    />
  ),
});
const positions = createRoute({
  component: PositionsPage,
  getParentRoute: () => rootRoute,
  path: "/positions",
  staticData: { group: "Books", icon: TableIcon, title: "Positions" },
});
```

`AppShell` takes:

| Prop            | What it is                                                                                                                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `appName`       | The app's name, at the top of the sidebar.                                                                                                                                                                          |
| `environment`   | `dev`, `qa` or `prod`, which a banner names; none unless set.                                                                                                                                                       |
| `commands`      | The palette's commands beside the pages: each `{ id, label, run }`, with `keywords`, `group`, `icon` and `shortcut`.                                                                                                |
| `header`        | What the header holds after the breadcrumbs, such as the data's as-of date.                                                                                                                                         |
| `sidebarHeader` | What the sidebar's header holds under the app's name, such as a choice of desk.                                                                                                                                     |
| `sidebarFooter` | The sidebar's footer in place of the user menu; put `<UserMenu />` in it to keep the menu.                                                                                                                          |
| `collapsible`   | `offcanvas` (the default) slides the sidebar away; `icon` folds it to a rail of icons, each named by a tooltip, and wants a `sidebarFooter` of `SidebarMenuButton`s, since the user menu needs the sidebar's width. |

Each route's content is a `Page`: its `title`, the page's one level-1 heading, a `description` under it and its
`actions` at the header's end, and below them its content. `layout="scroll"`, the default, scrolls the content under
the header, for cards, forms and small tables; `layout="fill"` gives it the window's height and no more, for a grid, a
pivot or a chart, which fills it and scrolls itself; other content takes the height with `flex-1`. Content that is not a `Page` scrolls in the shell's
padded column, as before.

```tsx
<Page
  title="Trades"
  description="The desk's trades today, newest first."
  actions={<Button variant="outline">Export</Button>}
  layout="fill"
>
  <Grid dataset={trades} />
</Page>
```

- **Breadcrumbs from data.** A route's `staticData.breadcrumb` titles its breadcrumb from its loader's data. A page
  whose data a query fetches gives its `Page` a `breadcrumb`, such as the bond's name once it has arrived, which
  titles the page's own breadcrumb, the last; the route's `title` shows until then.
- **The palette's commands.** A command is found by its label or its `keywords`, listed under its `group` ("Commands"
  unless set) with its `icon`, and its `shortcut`, such as `mod+shift+r`, shows beside it, is listed by `?`, and runs
  it with the palette closed. A page is found by its title or its group.
- **The keyboard and a screen reader.** Tab's first stop is "Skip to content", hidden until it has the focus, which
  moves the focus to the main region, past the sidebar and the header. When the pathname changes, the focus moves to
  the new page's heading, its `Page`'s title, or to the main region on a page with no level-1 heading, and the title
  is spoken once in a polite live region. A page that suspends for its data takes the focus on its heading once it
  renders. The first page shown, a change of the search parameters or the hash alone, such as a filter or a
  selection, and a dialog that is open keep the focus where it is. Slid off the canvas, the sidebar leaves the tab
  order and the accessibility tree; folded to its icons, it stays in both.
- **Shortcuts and scopes.** The page shown sits in a `ShortcutScope` named by its title, so a shortcut a page's
  component declares is the page's: it goes when the page does, `?` lists it under the page's title, and it wins over
  the app's for the same keys. A shortcut declared by a component inside a `DialogContent`, `AlertDialogContent`,
  `SheetContent` or `DrawerContent` is the dialog's: it runs while that dialog is the one in front, and the page's,
  and those of a dialog behind it, wait, so a dialog and its page may take the same keys, such as `mod+s`, without a
  conflict. `?` lists what runs on the page, not a dialog's. `<ShortcutScope name="Quotes">` gives a part of a page keys of its own the same way. Two
  shortcuts that take the same keys in the same scope, or in two as deep, conflict: the first declared runs, and the
  second logs one line to the console, such as `ERROR two shortcuts take r on Trades: "Refresh the positions" runs
  and "Refresh the trades" never does. Give one of them other keys.` It is logged, not thrown, so a conflict between
  components that meet only in some state never takes the page down; the gallery's checks and `vp run shot` see the
  console. `Mod+K` and `mod+k`, or `shift+?` and `?`, are the same keys.
- **Keys.** A combination is its modifiers, each followed by `+`, then its key, in any case. The modifiers are `mod`,
  Ctrl, and `ctrl`, the same key, `alt` and `shift`. The key is one character, such as `k`, `1`, `/`, `?` or `+`
  (`mod++`), or a name: `enter`, `escape` or `esc`, `space`, `tab`, `backspace`, `delete`, `insert`, `home`, `end`,
  `pageup`, `pagedown`, `arrowup`, `arrowdown`, `arrowleft`, `arrowright`, and `f1` to `f12`. A letter, a digit or a
  name needs `shift` when it is pressed with it; a symbol is the character the press makes, so `?` takes the Shift it
  needs, and `shift+1` is the 1 key with Shift. Any other modifier or key, such as `cmd+d`, is thrown in development,
  `ERROR the shortcut "cmd+d" names "cmd", which is no modifier: …`, and logged as that line in production, where the
  shortcut is left out rather than bound to the bare key. A key held down runs its shortcut once, and a key a grid or
  chart already handled runs none. A key without a modifier, such as `r` or `?`, waits while the focus is in a field,
  an editable element or a control that takes keys, such as a Select's trigger or a menu; one with a modifier, such
  as `mod+s`, runs there too.
- **Tooltips.** One `TooltipProvider` holds every tooltip in the shell to a 400 ms delay: once one has opened, its
  neighbours open at once, as on the sidebar's icon rail.

The navigation and layout components keep shadcn's names, props and parts. Where they differ, it is here:

- **Sidebar.** `SidebarProvider` keeps whether the sidebar is open in the `basis-ui-sidebar` cookie for a week, and
  reads it back on load, so the user's last choice wins over `defaultOpen`; an app passes no cookie to it. Ctrl+B, or
  Cmd+B on a Mac, toggles it, and `SidebarTrigger`'s tooltip says so. It folds to its icon rail, or slides off the
  canvas, over 150 ms, but only the sidebar's own panel moves: the space it holds in the page changes at once, so the
  page lays out once rather than on every frame, and its grids and charts resize once. Slid off the canvas, it is
  `inert`, out of the tab order and the accessibility tree, and its rail goes with it: the trigger and Ctrl+B bring
  it back. A sidebar on the
  right comes after `SidebarInset` in the provider, so its gap sits on the right. `SidebarInset` is the page's
  `<main>`; where a layout already has one, `render={<div />}` makes it a `<div>`.
- **Resizable.** It is @basis/ui's own build on the WAI-ARIA window splitter pattern, with no dependency, and sizes
  are percentages as plain numbers from 0 to 100: `defaultSize={30}` is 30 percent, where react-resizable-panels 4
  would read pixels. Give each `ResizableHandle` an `aria-label`, such as "Resize the trade list". To keep a layout,
  give each panel an `id`, store what `onLayoutChanged` reports after a drag or a key, and pass it back as
  `defaultLayout`:

  ```tsx
  <ResizablePanelGroup defaultLayout={stored} onLayoutChanged={store}>
    <ResizablePanel id="trades" defaultSize={40} minSize={20} maxSize={70}>
      …
    </ResizablePanel>
    <ResizableHandle withHandle aria-label="Resize the trade list" />
    <ResizablePanel id="detail" minSize={30}>
      …
    </ResizablePanel>
  </ResizablePanelGroup>
  ```

  Where a panel holds a grid or a chart, give the group `resizeOn="release"`: a drag then moves only the handle's
  line, and the panels resize once, when the pointer lets go, so the canvas lays out and redraws once rather than on
  every move. The keys resize at once either way.

- **Navigation Menu.** A top-level link takes `variant="trigger"` to look like the triggers beside it, where shadcn
  puts `navigationMenuTriggerStyle()` on it; give the menu an `aria-label`.
- **Links.** `BreadcrumbLink`, `PaginationLink`, `PaginationPrevious`, `PaginationNext`, `SidebarMenuButton` and
  `SidebarMenuSubButton` take `render` for the router's link, as in `<BreadcrumbLink render={<Link to="/desks" />}>`.
  A page link is a `ButtonLink`, and takes Button's `size`.
- **Pages.** `PaginationPrevious` and `PaginationNext` take `disabled` at the first page and the last. A disabled link
  drops its address and the router's link, so it goes nowhere and is not a stop for Tab, and keeps the link role with
  `aria-disabled="true"`, so a screen reader still hears it as unavailable: `<PaginationPrevious disabled={page === 1}
  render={<Link to="/trades" search={{ page: page - 1 }} />} />`. Given neither `href` nor `render`, one is a button,
  for pages the page holds rather than the address, which stays a stop for Tab while disabled and drops its click, its
  `onClick` given or not. Both look disabled by their own classes; a list the API pages in a `DataTable` takes `serverPages` instead
  (see "A list the API pages").
- **Keys.** Tabs move focus with the arrow keys and open the focused tab on Enter or Space. Accordion triggers are
  buttons in the tab order, without arrow-key movement between them, as Base UI 1.9 follows the WAI-ARIA authoring
  practices.

## Raising a toast

`BasisApp` renders the toasts' `<Toaster />` around the app, so raise a toast from anywhere, inside React or out, with
`toast`. An app that renders its routes without `BasisApp`, as a test may, renders `<Toaster />` once around them.

```tsx
import { toast } from "@basis/ui";

toast.add({ title: "Trade booked", description: "Bought 5,000 par at 99-16.", type: "success" });
toast.promise(save(), { loading: "Saving", success: "Saved", error: "Not saved" });
```

`type` picks the look: `success`, `warning`, `info` and `destructive` (or `error`, which `toast.promise` sets) each
show their status colour and icon, `loading` a turning loader, and anything else the plain toast. A toast closes
itself after five seconds unless `timeout` says otherwise; `timeout: 0` keeps it until the user closes it. Its
`actionProps`, such as `{ children: "Undo", onClick: restore }`, add a button. `priority: "high"` announces it to a
screen reader at once, for what the user must act on now. F6 moves the keyboard into the toasts, and Escape closes the
focused one.

`toastError(error)` raises the toast `BasisApp` raises for a failed mutation: the problem's title, its detail, each
field a 422 names and the request's reference. The same error again, its title, detail and fields alike, within 10
seconds of the last while its toast is open, raises no new toast: that one shows the latest reference and "This
happened 3 times.", and `toastError` returns its id. Once the toast is closed, the error raises a new one.

## Showing numbers and dates

`Num`, `Money`, `Pct`, `Bps`, `Price32` and `DateTime` show a value through the formatter, by parallax's rules, so it
reads the same in a card as in the grid. Pass `value` as the API sends it, a number, and for `DateTime` a Temporal value
or ISO 8601 text. `null` shows the formatter's null text, which is empty, and NaN its `—`. The formatter rounds once,
for display: to 15 significant digits, half away from zero, then to the decimals shown, two for a double unless
`decimals` says otherwise. `Num` and `numberText` show a whole number with none, so a count reads `58`, not `58.00`;
a column whose values may be fractions sets `decimals`, or shows by its display format, so its figures line up. For a
number inside text, such as a toast's, `numberText(value, { decimals })` gives the same text, and `numberText(change, { signed: true })` the sign a `signed` component writes. Never
round a number yourself: the lint refuses `toFixed`, `toPrecision`, `toLocaleString`, `Math.round`,
`Intl.NumberFormat` and `Math.ceil(n * 100) / 100` in an app, and each error names the component to use, or
`roundToTick` from `@basis/ui/numbers` for a value rounded to a step; an integer that is not shown, such as an index or
a pixel count, takes `Math.floor` or `Math.trunc`. Nor format a date: `toLocaleDateString`, `toLocaleTimeString`,
`Intl.DateTimeFormat` and `Intl.RelativeTimeFormat` are refused for `DateTime`, `relativeTime` from `@basis/ui/dates`,
or a Temporal value's `toString()` in text.

```tsx
import { Bps, DateTime, Money, Num, Pct, Price32 } from "@basis/ui";

<Num value={1234.5} />; // 1,234.50
<Num value={58} />; // 58: a whole number shows no decimals unless `decimals` says
<Num value={1_234_567.4} decimals={0} />; // 1,234,567
<Money value={-1234.5} />; // -$1,234.50
<Money value={2_500_000_000} abbreviate="B" />; // $2.5B
<Pct value={0.0525} />; // 5.25%
<Bps value={0.0025} decimals={0} />; // 25 bp
<Price32 value={99.515625} />; // 99-16+
<DateTime value="2026-11-06T14:30:00Z" />; // 2026-11-06 09:30:00, in New York time
<Num value={pnl} signed />; // +1,250.50 in the gain colour, -1,250.50 in the loss colour
```

- **Rates** and spreads are fractions, the one unit APIs send them in, as the formatter's `percent` and `bps` and
  `rateSuffixes` read them: 0.0525 is 5.25% and 0.0025 is 25 bp.
- **Money** takes an ISO 4217 `currency`, USD unless set, which gives the symbol, written after the sign, and the
  decimals: `€1,234.50`, `¥1,234`, `($1,234.50)` with `negative="parentheses"`.
- **`signed`** colours a gain and a loss with the `gain` and `loss` tokens and always writes the sign. The direction is
  the shown value's, so 0.001 at two decimals is `0.00`, in neither colour. `Formatted` and a DataTable numeric
  column take it too, and `numberText` writes the same text: `numberText(0.25, { signed: true })` is `+0.25`.
- **Figures** are tabular. `align="end"` makes a number a block aligned right, for a column of figures outside a
  table; in a `Table`, the cell's `variant="numeric"` aligns it.
- **`DateTime`** takes `zone`, `precision` (`seconds`, `milliseconds` or `microseconds`) and `show` (`date-time`,
  `date` or `time`). Text with an offset or `Z` is an instant, a bare date is a date, and a time without either is a
  wall-clock time shown as stored. It renders a `<time>` whose title gives the full instant with its offset and zone.
- Bad data never breaks a page: text that is not ISO 8601, a zone or currency that is none, and decimals no format
  takes show `—`, the formatter's text for an undefined result, as NaN does, and `DateTime`'s title gives the reason.
  The response's schema should have refused such text.

### Display formats

basis declares how each number shows: as `x-basis-format` on its property in the API's document, and in its Arrow
field's metadata under `basis.format`, as `{ kind, decimals, currency, step }` with `kind` one of `number`, `money`,
`pct`, `bps`, `price` and `price32`. A page shows a number by its format rather than choosing decimals:

```tsx
import { Formatted } from "@basis/ui";
import { displayFormats } from "#api/client.ts";

<Formatted value={row.interest} format={displayFormats.CouponRow.interest} />; // 2.0625, price at 4 decimals
```

- `vp run client-pull` writes `displayFormats` into `src/api/generated/formats.ts`, by schema and property; the app's
  `src/api/client.ts` re-exports it.
- `Formatted` shows the number through `Num`, `Money`, `Pct`, `Bps` or `Price32`, as the kind says. A format's
  `decimals` hold for every value, a whole one too, and a `number` or `price` format without them, or no format, shows
  the formatter's two, as a DataTable's column does, so a column's figures line up.
- A `DataTable` column with `variant: "numeric"` takes `format`, and its cells show by it.
- For Arrow a page reads itself, `readDisplayFormat(field.metadata.get(displayFormatMetadata))` gives a column's
  format. Parallax's grid, pivot and charts read it on their own, unless a layout sets the column's format.

## Taking amounts and dates

`AmountInput`, `Price32Input`, `TimeInput`, `AsOfDatePicker`, `DatePicker`, `MonthPicker` and `DateRangePicker` each go
in a `Field` with a `FieldLabel` whose `htmlFor` is their `id`. The first five draw their field's error line themselves, so a form passes them the field's errors as
`errors` rather than drawing a `FieldError` of its own; while what was typed cannot be taken, their own reason replaces
those errors.

`AmountInput` reads what is typed through `parseAmount` with the suffixes it declares, `amountSuffixes` unless set,
and shows the number it read under the input, such as `= 1,500,000`. Bond markets write `M` for thousands, so a par
field declares `parSuffixes`, and a spread `rateSuffixes`, where `25bp` is 0.0025. A rate needs its unit: a bare `25`
in a `rateSuffixes` field is refused with `"25" needs a unit: write 25% or 25bp.`, a bare `0` stands, and the echo
reads as a percentage, `= 0.25%` for `25bp`. The text is read exactly, the suffix moving the decimal point, and only
then converted to a number. Its value is that number, `null` while it is empty, and
the text itself while that reads as no number, which `amountSchema` refuses with the parser's reason and otherwise
turns into the number:

```tsx
import { AmountInput, Field, FieldLabel, amountSchema, parSuffixes, rateSuffixes } from "@basis/ui";

const ticketSchema = z.object({
  par: amountSchema(parSuffixes), // "Enter an amount." when empty
  spread: amountSchema(rateSuffixes).nullable(),
});

<form.Field name="par">
  {(field) => {
    const invalid = field.state.meta.isTouched && !field.state.meta.isValid;
    return (
      <Field data-invalid={invalid}>
        <FieldLabel htmlFor="par">Par</FieldLabel>
        <AmountInput
          id="par"
          suffixes={parSuffixes}
          value={field.state.value}
          onValueChange={field.handleChange}
          onBlur={field.handleBlur}
          aria-invalid={invalid}
          errors={invalid ? field.state.meta.errors : undefined}
        />
      </Field>
    );
  }}
</form.Field>;
```

A page that keeps only numbers or dates may hold its own state: `AmountInput`'s text that reads as no number, and a
date field's refused text, stay while the page holds `null` or ignores the change, so `-`, `(` and `1,` survive
typing, and go when the page sets another value:

```tsx
const [par, setPar] = useState<number | null>(null);

<AmountInput
  id="par"
  suffixes={parSuffixes}
  value={par}
  onValueChange={(next) => {
    setPar(typeof next === "number" ? next : null);
  }}
/>;
```

`Price32Input` takes a Treasury price as a trader types it: in 32nds, `99-16`, `99-16+` for a half or `99-162` for
eighths of a 32nd, as `formatThirtySeconds` and `Price32` write them, as a decimal, `99.5`, or as a bare handle, `99`,
read by `parsePrice32` from `@basis/ui/numbers`. It echoes the decimal under the input, `= 99.515625`, and shows the
price in 32nds once the field is left. Its value is `AmountInput`'s shape, the price, `null` while empty, or the text
while it reads as no price, which `price32Schema()` refuses with the parser's reason: `99-32` has more than 31 32nds,
`99-1` writes a 32nd in one digit, and a decimal between two eighths of a 32nd, `99.51`, is refused with the nearest,
`99-163`, so the price held is always the one shown.

`TimeInput` holds a `Temporal.PlainTime` in New York's wall-clock time, such as a cut-off. It is a text input in the mono
face with no popup: `9:30`, `0930`, `930`, `9.30`, `14:05` and `9:30 pm` are taken when the field is left or Enter
pressed, and shown back in 24 hours, `09:30`, or `09:30:15` with `seconds`. Up and Down step it to the next whole
multiple of `step` minutes, 1 unless set, within `min` and `max`. A time it cannot take leaves the value `null` and says
why, as a date field does:

```tsx
import { Field, FieldLabel, TimeInput } from "@basis/ui";

<Field>
  <FieldLabel htmlFor="cut-off">Cut-off</FieldLabel>
  <TimeInput
    id="cut-off"
    min={Temporal.PlainTime.from("08:00")}
    max={Temporal.PlainTime.from("17:00")}
    step={15}
    onValueChange={(time) => {
      setCutOff(time);
    }}
  />
</Field>;
```

`AsOfDatePicker` holds a `Temporal.PlainDate`. It takes business days on its `calendar`, SIFMA's unless set, from
`min` to `max`, where `max` is today in New York unless set and `null` leaves the future open. Uncontrolled, it starts
at the last business day before today, which `defaultAsOfDate()` also gives a form's default values. A typed
`2026-11-06` or `11/06/2026` is taken when the field is left or Enter pressed; a date it cannot take leaves the value
`null` and names the reason, such as `2026-11-11 is not a business day on the SIFMA (US bond market) calendar: it closes
for Veterans Day.` Its calendar button opens a month grid on the WAI-ARIA date picker dialog pattern: the arrows move a
day or a week, Home and End to the ends of the week, PageUp and PageDown a month and, with Shift, a year; Enter picks
and Escape closes. Closed days are muted, holidays also struck through, and early closes dotted, with the reason in each
day's name and title and under the grid.

`DatePicker` is the same field for any date, such as a maturity or a trade date: it takes weekends and holidays, its
grid still marking the market's closed days, has no bounds unless `min` or `max` sets them, and starts empty, its grid
opening on today.

`MonthPicker` holds a `Temporal.PlainYearMonth`, such as a statement's month: its button opens the year, with the year
before and after, and its twelve months; the arrows move a month, or a quarter up and down, Enter chooses, and months
outside `min` and `max` are disabled. With `clearable`, its popover offers Clear, which empties it and hands
`onValueChange` `null`; without it, `onValueChange` is only ever handed a month. A button that steps a year, or in the date pickers' grid a month or a year, is
disabled at the limit but keeps the focus, marked `aria-disabled`, so the focus that pressed it stays in the popover.

`DateRangePicker` holds a `DateRange` from `@basis/ui/dates`, and offers presets beside the same grid: month, quarter
and year to date, the prior month, quarter and year, each from its period's first business day to a business day, and
the past month, three months and year, to a business day, counted from `asOf`, the last business day before today
unless set. `presets` picks and orders them, and `rangeForPreset` gives the same ranges outside the picker. Two days
picked in the grid, in either order, make a range; under the grid, From and To take a range typed, on Enter or Apply,
and say why an end cannot be taken; Clear empties it, calling `onValueChange` with `null`.

Pass `today` to fix the date the pickers count from, as a test does.

## Showing and taking data

`DataTable`, `FilterBar`, `EntityPicker`, `SecurityPicker`, `FileImport` and `Board` are the firm's components for
small tables, filtering a page's rows, searching for an entity, importing a CSV file, and work laid out by stage.

### DataTable

`DataTable` is TanStack Table v9 drawn on `Table`'s parts, for a few hundred rows whose cells hold links and buttons.
Declare each column's `value`, which it sorts, copies and exports by, and draw the cell with `cell` when the value's
text is not enough:

```tsx
import { DataTable, Money, numberText, TextLink } from "@basis/ui";
import type { DataTableColumn } from "@basis/ui";

// The text the price's cell shows, for the filter: `$99.97`, rounded by the formatter, as the cell is.
const priceText = (price: number): string => `$${numberText(price, { decimals: 2 })}`;

const columns: readonly DataTableColumn<Position>[] = [
  {
    id: "cusip",
    header: "CUSIP",
    value: (row) => row.cusip,
    cell: (row) => (
      <TextLink render={<Link to="/bonds/$cusip" params={{ cusip: row.cusip }} />}>
        {row.cusip}
      </TextLink>
    ),
  },
  { id: "par", header: "Par", variant: "numeric", value: (row) => row.par },
  {
    id: "price",
    header: "Price",
    variant: "numeric",
    value: (row) => row.price,
    cell: (row) => <Money value={row.price} />,
    text: (row) => priceText(row.price),
  },
];

<DataTable
  label="Positions"
  columns={columns}
  data={positions.data?.data}
  getRowId={(row) => row.id}
  loading={positions.isPending}
  error={positions.error}
  onRetry={() => {
    positions.refetch().catch(reportError);
  }}
  selectable
  rowActions={(row) => [{ label: "Allocate", onSelect: () => allocate(row) }]}
  pageSize={25}
/>;
```

- **Columns.** A column with `variant: "numeric"` takes a number as the API sends it, and aligns right in tabular
  figures, its heading too; it sorts by value, shows by its `format`, the display format the API declares, and exports
  as a number. `signed: true` writes its sign and colours a gain and a loss, as `<Formatted signed />` does, for a
  change such as a day's P&L, whose filter matches `+0.25` as the cell shows it:
  `{ id: "change", header: "Change", variant: "numeric", value: (row) => row.price_change, format:
  displayFormats.Quote.price_change, signed: true }`. Any other column's value is text, a boolean or a number. `sortable`, `hideable` and `filterable` are on
  unless set to `false`. `width` sets a column's width in CSS pixels, which a wider cell widens.
- **Sorting.** A heading sorts its column ascending, then descending, then not at all; Shift adds the column to the
  sort, and each sorted heading shows its place. Missing values sort last either way. Text sorts as people read it,
  its runs of digits as numbers, so `Bond 2` comes before `Bond 10`; a column of identifiers says `identifier: true`
  and sorts by code point, so `037833100` comes before `912828XB1`, as `vp run new table` writes an id's column.
- **Selection.** `selectable` adds a checkbox to each row, named after the row, `Select ${rowLabel}`, as "Select
  1001" (`rowLabel`, the first column's value unless set), and one to the heading, "Select all rows", which selects
  every row the filter shows, on every page; a row's menu is the button "Actions for ${rowLabel}". `vp run docs
  DataTable` lists every control's role and name under "In a test". Shift with a click
  selects a range, and Space toggles the focused row's. `onSelectionChange` hears the selected rows and their ids, and
  again when new data, such as a refetch's, drops or replaces a selected row; hold the ids, which outlast a refetch.
- **Bulk actions.** `selectionActions` lists what can be done to every selected row at once, such as approving them,
  as `rowActions` lists a row's: each a `label`, an `onSelect`, and `variant: "destructive"` or `disabled` when they
  apply. They are buttons in the toolbar beside the count while any row is selected, and go once none is. It is given
  the selected rows the filters keep, on every page, in the table's order, and their ids, with the selection the
  table's or the app's. An action that empties the selection, as a cancel that takes the rows away does, leaves the
  focus on the count. The gallery's "DataTable's bulk actions" approves and cancels trades:

  ```tsx
  <DataTable
    label="Trades to approve"
    columns={columns}
    data={trades}
    getRowId={(row: Trade) => row.id}
    selectable
    selectionActions={(rows, ids) => [
      { label: `Approve ${rows.length}`, onSelect: () => approve.mutate(ids) },
      {
        label: `Cancel ${rows.length}`,
        onSelect: () => cancel.mutate(ids),
        variant: "destructive",
      },
    ]}
  />
  ```

- **Toolbar.** The text filter matches the text each cell shows, ignoring case: a number as its format writes it, as
  `5,000,000` or `99-16+`, and a column with a `cell` of its own by its `text`, so a column whose cell shows `Buy` for
  `B` declares `text: (row) => (row.side === "B" ? "Buy" : "Sell")`. It filters once typing pauses, 200 ms, or at once
  on Enter. The columns menu hides and shows columns. Copy puts the selected rows on the clipboard as TSV, which
  pastes into a spreadsheet's cells; Export CSV saves the rows the filters keep as `label.csv` (`exportName` to change
  it). Both write the columns showing, through `toTsv` and `toCsv`, which write a text cell that starts with `=`, `+`,
  `-` or `@` as text, not a formula. They write other text as RFC 4180 does, since other programs read it: Excel
  reads a CUSIP such as `037833100` as the number 37833100, while parallax's grid's Excel export keeps it as text.
- **Pages.** A table shows 50 rows a page unless `pageSize` says otherwise, and shows its pages once it holds more rows
  than a page, or is given a page size; rows the API sends a page at a time take `serverPages` (see "A list the API
  pages"). A new sort or filter goes back to the first page. The button to the page
  beyond the last stays focusable while disabled, so the focus stays where the user pressed it.
- **Status line.** Under the rows, a status line says which rows show: `Rows 26–50 of 120` on a paged table, and
  `120 rows`, or `8 of 120 rows` while a filter hides some, on one that is not. A screen reader reads it out as a
  filter, a sort or a page changes the rows, the sort in words that only it reads, such as `sorted by Par,
  descending`.
- **Rows.** `rowActions` lists a row's actions in a menu at its end, asked for when the menu opens. `onRowClick` hears a
  click on a row, but not on a link, button or checkbox in it, nor the end of a drag that selects text; it is a
  pointer's shortcut, so keep a link or an action in the row for the keyboard. Given a height, as with
  `className="h-96"` or in a `Page` that fills the window, the table's rows scroll under a header that stays in view,
  with a scroll padding of the header's height for the table's `density`, so a row the focus moves to is never under
  it.
- **States.** `loading` shows placeholder rows and marks the table busy; an `error` shows over the table, above the
  rows it still holds, as when a refetch fails, or alone while there are no rows; an empty table says so, in `empty`'s
  words when set.
- **The row cap.** A DataTable draws its page's rows into the page. Past its cap, 2,000 rows unless `rowCap` says
  otherwise, it shows an error that names the limit and suggests narrowing the filters. It also reports the error
  to telemetry. Use parallax's `<Grid>` for larger datasets. It draws only the rows on screen. At the cap, with the
  CPU slowed four times as on a Citrix desktop, its first page takes about 300 ms of the main thread, a key in its
  filter and a change of mode under 200 ms; `pageSize={2000}`, every row on one page, takes about 3 s.

The table's state is its own unless the app holds it. Each part is a value, a change that hears it, and a default for
a table that holds its own: `sorting`, `onSortingChange` and `defaultSorting`; `filter`, `onFilterChange` and
`defaultFilter`, the text filter's; `hiddenColumns`, `onHiddenColumnsChange` and `defaultHiddenColumns`; `page`,
`onPageChange` and `defaultPage`, from 0, a page past the last showing the last; and `selectedIds`,
`onSelectionChange` and `defaultSelectedIds`. A table that holds a part shows the app's value and tells it of each
change, so a saved view, a link or a test can set it. Columns written in place type their ids: a sort or a hidden
column, its default and its change name only those ids, so `defaultSorting={[{ id: "prce" }]}` does not compile.
Columns held in a variable of `DataTableColumn<Row>[]`, or built from data, have `string` ids and take any:

```tsx
import { DataTable } from "@basis/ui";
import type { DataTableSort } from "@basis/ui";
import { useState } from "react";

const [sorting, setSorting] = useState<readonly DataTableSort[]>([{ id: "par", desc: true }]);
const [selected, setSelected] = useState<readonly string[]>([]);

<DataTable
  label="Positions"
  columns={columns}
  data={positions.data?.data}
  getRowId={(row: Position) => row.id}
  sorting={sorting}
  onSortingChange={setSorting}
  selectable
  selectedIds={selected}
  onSelectionChange={(_rows, ids) => {
    setSelected(ids);
  }}
/>;
```

Under a FilterBar, give the table the bar's values as `filterBy`, as `filterRows` takes them. The table shows the rows
they keep, and keeps the selection of the rows they hide:

```tsx
const filters = useFilters(tradeFilters);

<FilterBar filters={filters} />;
<DataTable
  label="Trades"
  columns={columns}
  data={trades.data?.data}
  getRowId={(row: Trade) => row.id}
  filterBy={{ filters: tradeFilters, values: filters.values, fields: tradeFields }}
/>;
```

#### A list the API pages

When the API sends a list a page at a time, as a `GET` with `page` and `page_size` parameters answering a page of
`items` and the `total`, keep the page in the address and give the table the API's page with `serverPages`. The
gallery's "DataTable of the API's pages" is this page, ten trades a page:

```tsx
// src/routes.ts: the page from 1 beside the filters, or `validateSearch: pageSearchSchema()` without any
createRoute({
  path: "/trades",
  validateSearch: filterSearchSchema(tradeFilters).extend(pageSearchSchema().shape),
  /* … */
});

// src/pages/trades.tsx
import { DataTable, FilterBar, Page, useFilters, usePageSearch, useTelemetry } from "@basis/ui";
import { keepPreviousData, useQueryClient } from "@tanstack/react-query";
import type { ReactElement } from "react";

import { getListTradesQueryOptions, useListTrades } from "#api/client.ts";
import type { Trade } from "#api/client.ts";

/** How many trades a page asks the API for. */
const pageSize = 50;

function TradesPage(): ReactElement {
  const filters = useFilters(tradeFilters);
  const pages = usePageSearch({ pageSize });
  const params = { ...filters.values, page: pages.page, page_size: pages.pageSize };
  // The page before stays on screen while the next loads, rather than the table emptying at each move.
  const trades = useListTrades(params, { query: { placeholderData: keepPreviousData } });
  const queryClient = useQueryClient();
  const telemetry = useTelemetry();
  const report = (error: unknown): void => {
    telemetry.error(error, { source: "trades" });
  };
  return (
    <Page title="Trades">
      <FilterBar filters={filters} />
      <DataTable
        label="Trades"
        columns={columns}
        data={trades.data?.data.items}
        getRowId={(row: Trade) => String(row.trade_id)}
        error={trades.error}
        onRetry={() => {
          trades.refetch().catch(report);
        }}
        serverPages={{
          ...pages,
          total: trades.data?.data.total,
          stale: trades.isPlaceholderData,
          // The page a button would go to, fetched as the pointer rests on it, so a press shows it at once.
          onPrefetch: (page) => {
            queryClient.query(getListTradesQueryOptions({ ...params, page })).catch(report);
          },
        }}
      />
    </Page>
  );
}
```

- **The address.** `pageSearchSchema()` is the search parameter `page`, a whole number from 1, absent on the first
  page; one the address cannot hold, as `?page=0` or `?page=x`, opens the first. `usePageSearch({ pageSize })` reads it and gives
  `page` and `pageSize`, which the query sends, and `onPageChange`, which moves to another page in a history entry of
  its own, so Back goes to the page before and a link opens a page. A FilterBar's change goes back to the first page,
  since the old page may be past the new last.
- **Server operations.** With `serverPages`, sort and filter in the API. Give `serverPages.onExport` a callback
  that exports all matching rows, or omit it to hide export. Selection is scoped to the page. The local filter,
  sort and pagination props are incompatible with server paging.
- **The table.** `serverPages` takes the page, the page size, the API's `total` and the change, and its status line
  counts by the total: `Rows 51–100 of 1,240`, then `Page 2 of 25` between Previous page and Next page, which are
  disabled at the ends and stay focusable. A page past the last, from an old link, says `No rows on page 30, of 1,240`,
  and Previous goes to the last page. The table shows every row of `data`, and sorts, filters and exports nothing
  itself, since it holds one page: a sort or a filter goes to the API, and `filterable` or `exportable` turn those
  tools back on for the page alone. A selection holds the page's rows.
- **Between pages.** `placeholderData: keepPreviousData` keeps the page before on screen while the next loads, and
  `stale: trades.isPlaceholderData` marks the table busy and its status line `Loading rows 51–100 of 1,240` meanwhile.
  `onPrefetch` hears the page a Previous or Next button would go to as the pointer rests on it or the focus reaches
  it, and `queryClient.query` fetches it then: the press shows it at once, and no page is asked for that the
  user does not move towards. Neither a `useEffect` nor `usePrefetchQuery` is needed, which would fetch the next page
  each time a page shows, nor a route loader, which would put the generated client in `src/routes.ts` and so in every
  route's entry.
- **A page test** answers each page as the API does: the generated handler takes a function of the request, as
  `getListTradesMockHandler(({ request }) => ...)`, and `api.requests` shows which page was asked for. Ask for a button
  by its name, `Next page` or `Previous page`; `user.click` rests the pointer on it first, so the page is fetched by
  `onPrefetch` and shown by the press, one request:

  ```ts
  import { mockApi, renderApp, screen, userEvent } from "@basis/ui/testing";
  import { expect, test } from "vite-plus/test";

  import type { Trade } from "#api/client.ts";
  import { getListTradesMockHandler } from "#api/mocks.ts";
  import { routeTree } from "#routes.ts";

  // 60 trades, a page of 50 and one of 10; `trade` is one trade's fields.
  const trades = Array.from({ length: 60 }, (_unused, index): Trade => ({
    ...trade,
    trade_id: 1001 + index,
  }));
  const api = await mockApi(
    getListTradesMockHandler(({ request }) => {
      const query = new URL(request.url).searchParams;
      const page = Number(query.get("page") ?? "1");
      const size = Number(query.get("page_size") ?? "50");
      const items = trades.slice((page - 1) * size, page * size);
      return { items, page, page_size: size, total: trades.length };
    }),
  );

  test("Next page shows the trades of the second page", async () => {
    const user = userEvent.setup();
    renderApp(routeTree, "/trades");
    await user.click(await screen.findByRole("button", { name: "Next page" }));
    expect(await screen.findByText("Rows 51–60 of 60")).toBeTruthy();
    expect(api.requests).toContainEqual(
      expect.objectContaining({ path: "/trades", query: { page: ["2"], page_size: ["50"] } }),
    );
  });
  ```

### FilterBar

`FilterBar` filters a page's rows by their fields, and keeps the filters in the page's search parameters, so a
filtered view survives a reload, opens from a link, and Back and Forward step through it. Define the filters once, in
a module of their own, give the route their schema, and give the bar `useFilters`:

```tsx
// src/pages/trades-filters.ts, which src/routes.ts imports: types only from the generated client
import { defineFilters, parSuffixes } from "@basis/ui";
import type { Desk } from "#api/client.ts";

const tradeFilters = defineFilters({
  issuer: { kind: "text", label: "Issuer" },
  book: { kind: "choice", label: "Book", options: [{ value: "rates", label: "Rates" }, "Credit"] },
  desks: {
    kind: "multiChoice",
    label: "Desks",
    options: ["UST", "Agency", "IG"] satisfies readonly Desk[],
  },
  settles: { kind: "dateRange", label: "Settles" },
  par: { kind: "numberRange", label: "Par", suffixes: parSuffixes },
});

// src/routes.ts
createRoute({ path: "/trades", validateSearch: filterSearchSchema(tradeFilters) /* … */ });

// src/pages/trades.tsx
const filters = useFilters(tradeFilters);
const shown = filterRows(trades, {
  filters: tradeFilters,
  values: filters.values,
  fields: {
    issuer: (row) => row.issuer,
    book: (row) => row.book,
    desks: (row) => row.desk,
    settles: (row) => row.settles,
    par: (row) => row.par,
  },
});

<FilterBar filters={filters} />;
```

- **The route's file imports only types from the generated client.** It loads with every page, so the filters'
  module writes a choice's options out, `satisfies readonly Desk[]` with `import type`: a value import, as
  `Desk.options`, puts the client in the entry, which `vp run budget` then names as what grew.
- **Kinds.** `text` is a search box, matched ignoring case; `choice` a Select with "Any"; `multiChoice` a combobox
  whose choices are chips; `dateRange` a `DateRangePicker`, with `calendar`, `min`, `max` and `presets`; and
  `numberRange` two `AmountInput`s, with `suffixes`, either end left open. The last two load only when a filter of
  either kind is in the bar, in one chunk of their own, so a bar of text and choices does not carry the calendar or
  the amount parser; while one loads, its field holds its label and its space, so nothing moves when it comes. `defineFilters` keeps each choice's options
  as the literal values written, so `filters.values.book` is `"rates" | "Credit" | undefined`, and throws one `ERROR`
  line for a choice with no options, an empty one or one listed twice.
- **The address.** Each filter is the search parameter of its name, in the router's JSON, as
  `?book=rates&par={"min":5000000}`. `filterSearchSchema` is a Zod object, so `.extend({...})` adds the route's other parameters, and the router types
  them for `useSearch`, `Link` and `navigate`. A value a filter cannot take, from a stale link, opens as no filter
  rather than an error. A change keeps the route's other parameters and the page's scroll. `src/routes.ts` loads with
  the first page, not in a lazy chunk as each route's component does, so whatever the filters' module imports weighs
  on every route: write a choice's options out in it, rather than reading them from the generated client's values,
  and import the client's types with `import type`.
- **History.** A choice, a set of options, a range of days or a chip's clear is one history entry. Text and numbers
  go to the address once typing pauses, or at once on Enter or leaving the field, and each use of the field is one
  entry, so Back undoes the typing in one step. Every change goes back to the first page of a list the API pages,
  removing `page` from the address (see "A list the API pages").
- **Chips.** Each active filter shows a chip in words, such as `Par: at least 5,000,000`, whose button clears it;
  Clear all clears every filter in one entry. Clearing keeps the focus in the bar: on the next chip's button, else
  the one before, else the cleared filter's own control; after Clear all, on the first cleared filter's control.
- **The count.** `resultCount`, the number of rows the filters keep, shows as a status line under the bar, `12
  results`, which a screen reader reads out each time it changes: `<FilterBar filters={filters}
  resultCount={shown.length} />`.
- **The rows.** `filterRows` keeps the rows every active filter keeps; each of `fields` reads its filter's field from
  a row: text, or a list of texts, for `text`; the option's value for a choice; a `Temporal.PlainDate` or ISO 8601
  text for a range of days; a number for a range of numbers. The types hold each to its kind, `FilterCellOf`, so
  `(row) => String(row.par)` for a range of numbers does not compile. A field with no value, `null` or `undefined`,
  passes no active filter. Rows an
  API filters are filtered there: send it `filters.values`.
- **Saved views and tables.** `filters.values` is a `FilterValues`, plain JSON with dates as ISO 8601 text, which a
  saved view stores as it is; `filters.setAll(view)` restores one in one history entry, clearing the filters it leaves
  out and dropping a value the filters no longer take. `actions` puts the page's own controls, such as its saved
  views, at the end of the bar.

The example app's conventions page filters its table this way.

### SavedViews

`SavedViews` is a menu of a page's saved views: apply one, save the page's state as a new one, or save changes to,
rename, make the default or delete the one shown. Its button names the view shown, with "(changed)" once the page
differs from it. Give it a store, the page's state and `onApply`, which puts a view's state on the page. A view's state
is plain JSON: a grid's, pivot's or chart's `LayoutInput`, a `DataTable`'s sorting and hidden columns, or a filter bar's
`filters.values`, which `filters.setAll` restores.

```tsx
import { SavedViews, apiViewStore, browserViewStore } from "@basis/ui";
import { checkLayout } from "@basis/ui/analytics";

// This browser alone, under one key per page and part. checkLayout reads a stored layout, or says what is wrong.
const gridViews = browserViewStore({
  key: "positions.grid",
  parse: (state) => {
    const check = checkLayout(state);
    return check.ok ? check.layout : undefined;
  },
});

// Or the app's API, through its generated client, so a user's views follow them.
const tableViews = apiViewStore({
  key: "trades.table",
  calls: { list: listViews, put: putView, remove: deleteView, setDefault: setDefaultView },
  parse: (state) => tableViewSchema.safeParse(state).data,
});

<SavedViews label="Grid views" store={gridViews} state={layout} onApply={setLayout} />;
<FilterBar
  filters={filters}
  actions={<SavedViews store={tableViews} state={tableState} onApply={applyTableState} />}
/>;
```

- **Stores.** A store has a `key`, unique in the app, and four operations: `list`, `put` (a view new or changed, by its
  id), `remove` and `setDefault`. Each adapter reads what it loads through `parse`, so a view saved by an older page
  that the state no longer takes is dropped rather than applied, and a default that names no view is none.
- **The default.** Once the views load, the default view is applied, unless `applyDefault={false}`, as on a page opened
  from a link that names its own state.
- **Errors.** The views load and change through TanStack Query, under `["@basis/ui", "saved-views", key]`, so a failed
  change raises `BasisApp`'s error toast, as every failed mutation does, and the list stays as the store last gave it.

### EntityPicker and SecurityPicker

`EntityPicker` is a combobox that searches through a function the app passes, normally the generated client's
function for a search route, with the `signal` passed on so that a search a newer text replaced is aborted:

```tsx
import { EntityPicker, Field, FieldLabel } from "@basis/ui";
import { searchIssuers } from "#api/client.ts";

<Field>
  <FieldLabel htmlFor="issuer">Issuer</FieldLabel>
  <EntityPicker
    id="issuer"
    search={async (text, signal) => {
      const found = await searchIssuers({ name: text }, { signal });
      return found.data;
    }}
    itemKey={(issuer) => issuer.id}
    itemLabel={(issuer) => issuer.name}
    onValueChange={setIssuer}
  />
</Field>;
```

It searches once typing has stopped for `debounceMs`, 250 ms unless set, and at least `minLength` characters are
typed. Each text is a query on the app's query client, so a search retries, reports and signs the user out as every
other read does, a text searched a moment ago answers at once, and only the last text's results show. It needs a
`QueryClientProvider` above it, which `BasisApp` is. `queryKey` puts the searches under the generated client's key
for the route; unless set, each picker keeps its own. `validate` refuses a text before it is sent, with the reason the
picker shows. The popup's status line says what the picker is doing, politely to a screen reader: waiting for text,
searching, why the text cannot be searched, the error, how many results arrived, as `3 results`, or that nothing
matched. The arrow keys move through the results
and Enter chooses one; `multiple` chooses several, shown as chips, each with a button that removes it.

`SecurityPicker` is an EntityPicker whose text is a CUSIP, an ISIN or a SEDOL (`kinds` narrows them). It reads the
text by its length with `parseSecurityIdentifier` from `@basis/ui/securities`, checks it, check digit and all, and
searches only for a valid identifier, which its `search` receives with its kind; otherwise it says why, such as
`"91282CRF1" is not a CUSIP: its check digit should be 0; look for a mistyped character.` With `kinds`, the search is
handed only those kinds, typed so: `kinds={["cusip"]}` hands it a `SecurityIdentifierOf<"cusip">`, whose `value` is a
`Cusip`, and a search that takes only a CUSIP does not compile on a picker that reads all three.

```tsx
<SecurityPicker
  id="security"
  search={async (identifier, signal) => {
    const found = await findSecurities({ [identifier.kind]: identifier.value }, { signal });
    return found.data;
  }}
  itemKey={(security) => security.cusip}
  itemLabel={(security) => security.description}
/>
```

With `multiple`, it chooses several, as chips, and a list pasted into it, identifiers one per line or separated by
spaces, commas or semicolons, as copied from a sheet, adds every security the list finds at once: each identifier is
checked and searched for, the first security each finds is added, once, after those chosen, and the line under the
picker says how many were added and why each other found none. One paste looks up at most 200.

### FileImport

`FileImport` takes a CSV file or an Excel workbook through its drop zone or its file button and reads it in the
browser: a CSV with `parseCsv` from `@basis/ui/utils` (RFC 4180: quoted fields, doubled quotes, line breaks inside
quotes, and a header row), a workbook (.xlsx, .xlsm, .xltx or .xltm) with `readWorkbook`. It maps the columns by their
headers to the app's Zod schema, and previews every row with each refused cell marked and its reason in words.
Confirming hands `onImport` only the valid rows, typed by the schema. An API that takes one row a request gets them
through `eachLimited` from `@basis/ui/utils`, one at a time, in the file's order, and the page says which the API
refused and why, since a refusal does not stop the rows after it:

```tsx
import { FileImport, amountSchema, describeError, parSuffixes } from "@basis/ui";
import { cusipSchema } from "@basis/ui/securities";
import { eachLimited } from "@basis/ui/utils";
import type { EachResult } from "@basis/ui/utils";
import { useState } from "react";
import { z } from "zod";

const positionRow = z.object({
  cusip: cusipSchema(),
  par: amountSchema(parSuffixes),
  book: z.enum(["Rates", "Credit"]).optional(),
});
type PositionRow = z.output<typeof positionRow>;

const createPosition = useCreatePosition({ mutation: { meta: { errorToast: false } } });
const [refused, setRefused] = useState<readonly EachResult<PositionRow, unknown>[]>([]);

<FileImport
  schema={positionRow}
  headers={{ par: ["Par", "Par amount"] }}
  onImport={async (rows) => {
    const results = await eachLimited(rows, 1, async (row) =>
      createPosition.mutateAsync({ data: row }),
    );
    setRefused(results.filter((result) => !result.ok));
  }}
/>;
<ul aria-label="Rows the API refused">
  {refused.map((result) =>
    result.ok ? null : (
      <li key={result.item.cusip}>
        {result.item.cusip}: {describeError(result.error).detail}
      </li>
    ),
  )}
</ul>;
```

- **Headers.** A column matches a key by the key itself or a header `headers` gives it, ignoring case, spaces and
  punctuation, so `Par Amount` and `par_amount` match `"Par amount"`. The header is the first row, or the first of the
  first ten that holds every column the schema needs, so a report's title rows above it are left out. A column the
  schema lacks is ignored and named in the preview; a column it needs and the file lacks refuses the file.
- **Cells.** The schema reads text, as a CSV's cells are: `z.coerce.number()`, `amountSchema(...)`, `z.enum(...)`, and
  `cusipSchema()`, `isinSchema()` or `sedolSchema()` from `@basis/ui/securities`, which refuse a cell with the check's
  reason, such as its check digit. An empty cell is a missing value, which an optional field takes and a required one
  refuses as empty.
- **Workbooks.** A workbook's cells read as the text Excel shows, without its display format: a number to its 15
  significant digits (a cell showing 5.00% reads 0.05), a date or time in ISO 8601 (`2026-11-09`,
  `2026-11-09T09:30:00`, `09:30:00`), a boolean as `TRUE` or `FALSE`, and a formula as its saved result. A cell holding
  an Excel error such as `#N/A`, or a formula Excel never calculated, refuses its row with the reason. The preview
  numbers rows as Excel does. The sheet is the one `sheet` names, ignoring case, or else the first visible sheet that
  holds the schema's columns, and only it is read before the preview shows. When visible sheets follow it, as in a
  workbook with a tab a month, the preview has a Sheet select of them, which reads a sheet when it is chosen, and says
  why a sheet without the schema's columns cannot be imported and drops it from the select.
- **Limits.** The drop zone states them: 5 MB and 10,000 rows unless `maxBytes` and `maxRows` say otherwise. A file
  over either, one that is neither CSV nor a workbook, or one that cannot be read is refused with the reason and what to
  do.
- **Other spreadsheets.** An .xls of Excel 97-2003, a binary .xlsb, an OpenDocument .ods and a workbook protected with
  a password are refused with how to save them as an .xlsx, since reading them would take a dependency of megabytes. A CSV's text is
  read as UTF-8, as Excel's "CSV UTF-8" saves it, or as Windows-1252, as its plain "CSV" does.
- **Importing.** While `onImport`'s promise is pending the button waits, keeping the focus; if it rejects, its error
  shows over the preview, which stays for another try. So an `onImport` that books row by row keeps the API's
  refusals for the page to show, as above, rather than rejecting, since a second try would book the booked rows again.
  `eachLimited(rows, limit, run)` runs `run` for each row, `limit` at a time, and gives `{ ok: true, item, value }` or
  `{ ok: false, item, error }` for each, in the rows' order, never stopping at a failure.
- **Focus and loading.** The import keeps one element round its stages, and the focus follows them: the preview's
  summary, `positions.csv: 120 rows, 118 ready to import, 2 with problems.`, is a status line that takes the focus as
  the preview opens, and "Choose a file" takes it again on the way back. The workbook reader loads, as a chunk of its
  own, only when a workbook is chosen, so a page that imports CSV never fetches it.
- **Testing.** `workbookFile` from `@basis/ui/testing` writes a workbook for a test, as Excel lays one out, so no .xlsx
  is committed: `await workbookFile({ Positions: [["CUSIP", "Par"], ["037833100", 1_000_000]] })` is a `File` to upload
  to the input labelled "CSV or Excel file". The preview's table is "Rows in FILE", and the button that sends the valid
  rows "Import 1 row" or "Import 118 rows"; `vp run docs FileImport` lists every control under "In a test", and
  `vp run shot /import --step 'upload:CSV or Excel file=tests/positions.csv'` shows the preview in the running app.

### Board

`Board` lays work out by stage: cards in columns, such as tickets by state, and optionally in a lane per person or
desk across them. Its column and lane ids are its own types, inferred from `columns` and `lanes`, so an item in a
column the board does not have does not compile, and `onMove` and `canMove` hand the app its own union:

```tsx
import { Board } from "@basis/ui";
import type { BoardColumn, BoardItem, BoardLane } from "@basis/ui";

type State = "todo" | "doing" | "review" | "done";
type Person = "avery" | "blake";

interface Ticket extends BoardItem<State, Person> {
  readonly title: string;
}

const states: readonly BoardColumn<State>[] = [
  { id: "todo", title: "To do" },
  { id: "doing", title: "Doing" },
  { id: "review", title: "In review" },
  { id: "done", title: "Done" },
];
const people: readonly BoardLane<Person>[] = [
  { id: "avery", title: "Avery" },
  { id: "blake", title: "Blake" },
];
// The app's tickets, as its API's query gives them.
const tickets: readonly Ticket[] = ticketsQuery.data ?? [];

<Board
  aria-label="Tickets"
  columns={states}
  lanes={people}
  items={tickets}
  cardLabel={(ticket) => `${ticket.id} ${ticket.title}`}
  renderCard={(ticket) => <TicketCard ticket={ticket} />}
  canMove={(ticket, to) =>
    to.column !== "done" || ticket.column === "review" || "Only a ticket in review is done."
  }
  onMove={(ticket, to) => moveTicket.mutate({ id: ticket.id, state: to.column, person: to.lane })}
/>;
```

- **Ids.** Columns written in place, or typed as `BoardColumn<State>`, make `State` the board's columns. Columns that
  come from data, typed `BoardColumn` with a `string` id, take any item. On a board without lanes a move's `lane` is
  `undefined`, and an item's `lane` is ignored.
- **Moving.** A card moves three ways, each through `onMove(item, { column, lane })`: dragged onto another cell with
  the browser's drag and drop; Ctrl with Left or Right to the next column, or with Up or Down to the next lane; or the
  board's "Move to" menu, opened by the button beside the card, or from the card by the context-menu key or
  Shift+F10, which lists every other column and lane. Without `onMove` the board is read only.
- **Refusing.** `canMove` returns `true`, or `false` or a sentence saying why not. A refused cell takes no drop and is
  left out of the menu, and a refused drag or key is said: "1 Settle was not moved to Done: Only a ticket in review is
  done."
- **Focus and what is said.** The board is one tab stop: the focused card, and its menu button after it. The arrow
  keys move the focus, Home and End to a cell's ends, Enter opens the card (`onOpen`, also a double click) and Space
  chooses it (`onSelect`, also a click; `selected` draws it). After a move by a key or the menu, once the card is drawn
  in its new cell, the focus is on it, and a polite status line says "Moved NAME to COLUMN", with "in LANE" on a board
  with lanes. An app that moves the card when its API answers keeps the focus and the words until then.
- **Cost.** A card is drawn again only when its item, focus, selection or drag changes, so keep `renderCard` and
  `cardLabel` stable, as the React Compiler does for a function that captures nothing new, and give a changed item a
  new object. Each card is laid out only in view (`content-visibility`), with no motion or shadow. An item's `section`
  heads a run of cards in a cell, such as an on-hold strip.

## Seeing a page: `vp run shot`

`vp run shot ROUTE` pictures a route of the app in headless Chromium and writes five files to `.shots/`, named after
the route: the page as `NAME.png`, its accessibility tree as `NAME.aria.yml`, its console errors as
`NAME.console.txt`, each request to `/api` as `NAME.network.txt`, and axe's accessibility check as `NAME.axe.txt`. It
starts `vp dev` in fixture mode and stops it after, or uses this app's `vp dev` when one is running, so never start one
for a shot.

```sh
vp run shot /positions --mode dark --density comfortable
vp run shot /settlements/new --step 'type:Amount=1,000,000' --step 'click:Save' --step 'wait:Saved'
vp run shot /import --step 'upload:CSV or Excel file=tests/trades.csv' --step 'wait:Import 2 rows'
vp run shot /risk --step 'dblclick:css=[role=grid]@180,52'
vp run shot /bonds/US91282CRF04 --all --compare baselines --json
```

| Option                           | What it does                                                                                 |
| -------------------------------- | -------------------------------------------------------------------------------------------- |
| `ROUTE...`                       | The routes to picture, each starting with `/`                                                |
| `--all`                          | Every route of the app's router as well; a route with a parameter only through a ROUTE of it |
| `--mode light\|dark`             | The mode, light by default; `--dark` is the same as `--mode dark`                            |
| `--density compact\|comfortable` | The density, compact by default; `--comfortable` is the same as `--density comfortable`      |
| `--theme NAME`                   | The theme, one of `themeNames`; `ink`, the one theme, by default                             |
| `--width N`, `--height N`        | The viewport, 1280 by 800 by default                                                         |
| `--wait MS`                      | How long to let the page settle, after it loads and its network is quiet, 500 by default     |
| `--selector CSS`                 | Picture the one element the selector picks, rather than the whole page                       |
| `--step STEP`                    | Click, double-click, hover, type, upload, press or wait before the picture, in order         |
| `--compare DIR`                  | Compare each picture with DIR's of the same name, pixel for pixel                            |
| `--json`                         | Print one line of JSON, the type `ShotReport` from `@basis/ui/preset`                        |

- **The mode, density and theme** are set through the preferences cookie the head script reads, as the user menu sets
  them, so the page is never edited. Their names join the files', as `positions-dark-comfortable.png`, a theme other
  than the default's before them, were more than Ink to ship, and a selector's
  joins after two dashes, as `positions--exposure.png`.
- **The network file** has a line for each request to `/api`, with its status and what answered it, which fixture mode
  names in the `x-basis-fixture-source` and `x-basis-fixture-file` headers: `record` from `.fixtures/`, `fixture` from
  `fixtures/`, `generated` from orval's mocks, `none` when nothing did, or `live` from the API `BASIS_API_URL` names.

  ```text
  GET /api/bonds/US91282CRF04 200 fixture fixtures/bond-US91282CRF04.json
  ```

- **The axe check** runs WCAG 2.2's rules at levels A and AA and axe's best practices, as the gallery's shots do, with
  one `ERROR` line for each element at fault, naming the rule, the element and axe's fix. Four things Base UI does in
  every app are excepted, each by its rule and a selector the element or an ancestor matches: `region` in
  `[data-base-ui-portal]`, a popup portalled outside the landmarks; `aria-hidden-focus` at
  `[data-base-ui-focus-guard]`, a popup's focus guards; `aria-hidden-focus` and `page-has-heading-one` while a
  combobox's list is open, which hides the page; and `aria-hidden-focus` in a high-priority toast Base UI hides until
  it has focus.
- **A step** is `click:TARGET`, `dblclick:TARGET`, `hover:TARGET`, `type:TARGET=TEXT`, `upload:FILE`,
  `upload:TARGET=FILE`, `press:KEY`, `wait:MS` or `wait:TARGET`. A TARGET is a control's exact name, label or
  placeholder, or an element's exact text, or a CSS selector when it starts with `#`, `.` or `[`, or after `css=`. It
  must pick one element that shows, within 5 s. Steps act on one route.
  - **A double click** is how a grid's or a pivot's cell drills. The grid draws its cells on a canvas, which has no
    element for each, so give the grid and a point in it, `@X,Y` in CSS pixels from its top left corner, read from the
    picture: `dblclick:css=[role=grid]@180,52`. A click and a hover take a point too.
  - **An upload** chooses FILE, a path from the app's root, such as a file under `tests/` or `fixtures/`: in the page's
    one file input with `upload:tests/trades.csv`, or in the input a TARGET names, hidden or not, as FileImport's
    `upload:CSV or Excel file=tests/trades.csv`, or in the chooser a button opens, as `upload:Choose a file=tests/trades.csv`.
    A FILE the app does not hold fails before the page opens, and one outside the app is refused: copy it in first.
- **`--all`** reads the routes from the TanStack Router the page makes. A route with a parameter, as
  `/bonds/$security`, is pictured through a ROUTE that is one of its pages, and skipped, with a line that says so,
  without one.
- **The console file** has a line for each console error and uncaught exception, then a line marked `shown, not
  counted` for each of the API's 4xx answers to a query or a mutation: `BasisApp` reports them to telemetry, which logs
  `[telemetry] error ApiError`, and Chromium logs the response's status, but the page shows them, as a 422 on a form's
  fields or a 404 in an `ErrorAlert`, so they fail nothing. A 5xx, a request that failed, and every other error count.
- **`--compare DIR`** holds each picture to `DIR/NAME.png` with Playwright's comparator, as the gallery's shots are
  held, and one that differs gets `.shots/NAME.diff.png` with the changed pixels in red. A picture is made a baseline
  by copying it there. Text draws differently from one operating system to the next, so make and compare baselines in
  WSL.

A console error other than those answers, whose `ERROR` line quotes the first, an axe violation, a step that cannot be
taken, a selector that picks no one element, a picture that differs from its baseline, or has none, and a route that
matches none of the router's paths, whose picture is the page not found, each fail the task with an `ERROR` line that
ends in its fix, and the files are still written, so the picture shows the page as it stood. A route that cannot be
pictured at all, as one whose load times out, fails with its line, and the routes before and after it are still pictured
and reported.

It needs the Chromium that `@basis/ui`'s Playwright pins, which `vp dlx playwright@1.65.0 install chromium` installs, as
`vp run doctor` says. It trusts only the `vp dev` that answers on the app's port with the app's own folder, and one it
starts writes its output to the task's, so a fixture's `ERROR` line shows there. The skills in `skills/`, which `vp
run sync` writes into each app at `.agents/skills/` and `.claude/skills/`, tell an app's agent how: `drive-the-app` to
look at its pages and click through them, `build-a-page` to start a page from an operation, `show-data` to use the
grid, pivot and charts, and `verify-the-app` to run and read `vp run verify`.

## Weighing the build: `vp run budget`

`vp run budget` builds the app, serves `dist/` with `/api` answered from `fixtures/` as fixture mode answers it, opens
each route in headless Chromium as a signed-in user opens it, and weighs the JavaScript and CSS the route loaded,
gzipped, once its page shows and its requests stop: its lazy chunks and workers included, and nothing from a cache.
Add `wasm` after the JS and CSS limits for routes that start a worker, for example
`{ css: 33, js: 550, wasm: 1600 }`. The default WebAssembly allowance is zero, even for new routes.
A page using only the base components should never download the analytics engine.
The production build signs in, so the task answers the token request `src/sign-in.ts` makes to another origin with a
stand-in user's token. A budget is two numbers of kilobytes per route, `js` and `css`, and a route with path
parameters is named by an example, such as `"/bonds/US91282CRF04"`. It prints one line a route:

```sh
$ vp run budget
/                    JS 245.7 of 255 kB, CSS 28.5 of 30 kB, gzipped
/bonds/US91282CRF04  JS 255.4 of 265 kB, CSS 28.5 of 30 kB, gzipped
/conventions         JS 249.7 of 260 kB, CSS 28.5 of 30 kB, gzipped
/settings            JS 247.1 of 265 kB, CSS 28.5 of 30 kB, gzipped, by the app's largest budget, as it has none of its own
```

- **Every route of the router is weighed.** Those the budget names first, then each other path of the app's router,
  held to the largest budget the app gives, so a new page needs no step; one with a parameter is opened at a value a
  fixture gives, and one no fixture gives a value to fails with the line to add.
- **A route over its budget** fails with an `ERROR` line that names its three largest scripts, the entry, which every
  route loads, marked, and what grew since the route last passed, which the task keeps in
  `node_modules/.cache/basis-ui/budget.json`. When the entry grew, the cause is most often a value import in
  `src/routes.ts`, as a filter's options read from the generated client, and the line says to move it.

  ```text
  ERROR /bonds loads 284.3 kB of JavaScript gzipped, over its budget of 260 kB; its largest scripts are assets/index-*.js 226.7 kB (the entry, which every route loads), assets/client-*.js 38.7 kB and assets/page-crumb-*.js 16.8 kB; since it last passed, on 2026-12-04, assets/client-*.js is new at 38.7 kB: load what the page does not show at first through a lazy import, ...
  ```

- **A page that never shows** fails: a route whose router never settled, whose route errored, or which found no
  router, fails with an `ERROR` line quoting what the page shows, since its weight would be the shell's alone.

Split a page that
loads much of what it does not show at first, such as a chart behind a tab, through a lazy import; the template's
routes load each page with `lazyRouteComponent`, so `@basis/ui/analytics` loads only on the pages that use it. `@basis/ui`
is built as one module for each of its own and declares only its stylesheets as side effects, so an app's bundle holds
only the components it imports. Most of what is left is the libraries every app shares: of an app of one card's
543 kB of JavaScript before gzip, React DOM is 207 kB, Zod 83 kB, the router 72 kB, Base UI and Floating UI 65 kB, and
`@basis/ui` 47 kB. The task needs the same Chromium as `vp run shot`.

## Serving the build

`vp build` writes `dist/`, and `FILE.gz` and `FILE.br` beside each built file over 1 KB that compression helps
(scripts, styles, HTML, JSON, SVG, wasm, Arrow), so the server sends the smaller one the browser accepts without
compressing on each request: Brotli at quality 11, or 9 for a file over 1 MB, and gzip at 9. It adds about 0.1 s to
the example's build and 0.3 s to parallax's demo's, whose 5 MB of wasm ships as 1.1 MB. A server should send
`Cache-Control: public, max-age=31536000, immutable` for the hashed files in `assets/` and `no-cache` for
`index.html`.

An app made from the template holds a `Dockerfile`, a `Caddyfile` and a `.dockerignore`: an image that serves `dist/`
with Caddy, each file's `.br` or `.gz` when the browser accepts one, the hashed assets cached as immutable and every
other path `no-cache`, `index.html` answering each route the app owns, and a missing asset a 404. They are the app's
own, a starting point that `vp run sync` neither writes nor checks: the app points `FROM` at the firm's registry, pins
its tag, sets the user its cluster requires, and writes its own pipeline, which basis-ui does not provide. An app made
from an earlier template holds them, and `azure-pipelines.yml`, with basis-ui's header as their first line; its next
`vp run sync` removes the header and keeps the rest.

What basis-ui leaves to the app's server and pipeline:

- **Configuration that differs by environment.** The build holds it: the environment banner is `AppShell`'s
  `environment` prop, `/api` is the page's own origin, the token endpoint is named in the template's `src/sign-in.ts`, and the lint
  keeps `fetch` to the generated client, so the page reads no file of the server's. One image promoted from dev to
  production with a different banner or endpoint needs a way to supply them that basis-ui does not have yet.
- **Security headers.** The template's `Caddyfile` sends no `Content-Security-Policy`, `X-Content-Type-Options`,
  frame or referrer policy, and keeps no access log, and when the ingress does not route `/api/*` there, a request
  for it is answered with `index.html` and a 200. A CSP must allow at least the head script, inline in `index.html`,
  by its hash, which changes with `@basis/ui`'s releases; `@basis/ui/analytics`'s module worker, from the app's own origin
  (`worker-src 'self'`); its WebAssembly (`'wasm-unsafe-eval'` in `script-src`); and requests to `/api` and to the
  token endpoint (`connect-src`). No app has run under a CSP yet, so those are what reading the code finds, not a
  tested policy.

## Showing a query's states and small charts

`QueryState` takes a query as `useQuery` returns it and shows whichever state it is in: a skeleton while it first
loads, an `Empty` with `idleTitle` while a disabled query waits for what it needs, such as the user's choice, an
`ErrorAlert` read from the API's problem details with a retry, an `Empty` when there is nothing to show, and
otherwise its children with the data, under the time it was current, in the warning colour once older than
`staleAfter`:

```tsx
<QueryState query={positions} emptyTitle="No positions" staleAfter={{ minutes: 15 }}>
  {(rows) => <PositionsList rows={rows} />}
</QueryState>
```

`StatCard` is a dashboard's figure on a small card: its `label`, its `value` as one of the number components, in
large tabular figures, its `change` with an arrow and a sign as well as a colour, written as a percentage unless `as`
says `bps` or `num`, and its `trend`, recent values drawn as a sparkline. `rising: "loss"` colours a rise the loss
colour, as for a spread; `loading` shows a skeleton in place of the figure:

```tsx
<StatCard
  label="NAV"
  value={<Money value={nav} abbreviate="M" />}
  change={{ value: 0.021, label: "vs yesterday" }}
  trend={navDays}
  trendLabel="NAV over the last 30 days"
  loading={positions.isPending}
/>
```

`Sparkline` draws a series too small for parallax, such as a KPI card's last 30 days, as an SVG line named by its
`label`; `trend` colours it gain or loss by its first and last values, and `rising="loss"` turns that round for a
yield. `CellBar` puts a bar of a value behind its text in a table cell, as a share of `max`, the column's largest
magnitude, growing both ways from the middle when `signed`:

```tsx
<Sparkline label="NAV over 30 days, up 2.1%" values={nav} trend />;
<CellBar value={row.pnl} max={largestPnl} signed>
  <Money value={row.pnl} />
</CellBar>;
```

`HeatCell` fills a table's cell with its value's heat, on the theme's sequential scale from `min` to `max`, or on the
diverging scale either side of `mid`, 0 unless set; give every cell of a column the same domain. Its text takes the
ink that reads better on its step, the page's text or its background, measured from the stylesheet in the theme and
mode shown and again when either changes, since the scales' middle steps favour one ink in light mode and the other in
dark. It fills the cell to its edges, as a `DataTable` column's `cell`:

```tsx
const october: DataTableColumn<Returns> = {
  id: "october",
  header: "Oct",
  variant: "numeric",
  value: (row) => row.october,
  cell: (row) => (
    <HeatCell value={row.october} scale="diverging" min={-0.04} max={0.04}>
      <Pct value={row.october} signed />
    </HeatCell>
  ),
};
```

`DescriptionList` is a detail page's facts, such as a bond's terms: `items` of a `term` and its `description`, each term
in the muted colour beside its value, or above it with `layout="above"`, in one, two or three `columns`.

## Using the icons

`@basis/ui` exports a set of lucide's icons under lucide-react's names with the `Icon` suffix: each icon's current
name, such as `TriangleExclamationPointIcon`, and its older aliases, such as `TriangleAlertIcon` and
`AlertTriangleIcon`. `vp run docs icons` lists every one by group, `vp run docs NAME` says whether one exists and how
to import it, and `vp run docs --search arrow` finds them by a word of their names. An app installs no icon package.

- **Size.** A component sizes the icons inside it, as Button and Badge do. Beside text in a Button or Badge, an icon
  takes `data-icon="inline-start"` or `data-icon="inline-end"`, which adjusts the padding on that side. Outside a
  component that sizes it, an icon is 24 px square. `className` may resize or place it, as with `size-4` or `shrink-0`.
- **Colour.** An icon draws in the current text colour. `shadcn/no-restyle` rejects colour, opacity and motion classes
  on an icon, so a coloured icon sits in an element that sets the colour, such as `<span className="text-success">`.
- **Props.** An icon takes an `<svg>` element's props except `children`, `color`, `fill`, `stroke`, `strokeWidth`,
  `strokeLinecap`, `strokeLinejoin`, `viewBox` and `xmlns`. It has none of lucide-react's `size`, `color`,
  `strokeWidth` or `absoluteStrokeWidth`.
- **Names.** An icon is hidden from assistive technology unless an `aria-*` prop or `role` is set. An icon that carries
  meaning on its own, with no text beside it, takes an `aria-label`; inside an icon-only Button, the Button takes it.

An icon `@basis/ui` lacks is added to it, in a basis-ui pull request, never drawn in an app.

## Using the numbers and utils modules

`@basis/ui/numbers` and `@basis/ui/utils` hold what an app would otherwise add a decimal library or lodash for. Every
number an API sends is a double, and every rate a fraction. Import them by subpath:

```ts
import { formatThirtySeconds, percentChange, roundToTick, shares } from "@basis/ui/numbers";
import { debounce, sortBy, toCsv } from "@basis/ui/utils";
```

- Show a number through the number components, which round it once; don't round it first.
- `sumPrecise` adds doubles exactly, where adding them in turn would drift: a total on screen comes from it or from
  parallax's exact sums. A sum of nothing is `0`, never the `-0` `Math.sumPrecise` gives for an empty list, so a desk
  with no trades totals `0` and a test's `toBe(0)` holds.
- `roundToTick` rounds a price or a rate to a tick exactly, reading each double at its shortest digits; `shares` gives
  each value's weight in a total, summing to exactly 1 at the scale asked for; `percentChange` divides by the base's
  size; `formatThirtySeconds` and `parseThirtySeconds` write and read Treasury prices in 32nds.
- Anything with a market convention, such as accrued interest, day counts, yields or risk, is the API's to compute.
- `utils` follows es-toolkit's signatures, and differs where the types would otherwise lie or lodash surprises:
  `keyBy`, `countBy` and `fromEntries` return `Partial` records, `zip` types the `undefined` it pads with, `throttle`
  never calls twice within its wait, and `sortBy` puts missing values last in either order. `compareIdentifiers`
  orders identifiers by code point, where `sortBy` reads digits as numbers.
- `eachLimited(items, limit, run)` runs an async `run` for each item, at most `limit` at a time, `1` for one after
  another, as a request per row of an import or per selected trade wants, where a loop's `await` fails the lint and
  `Promise.all` sends every request at once. It resolves once every one has finished, with `{ ok: true, item, value }`
  or `{ ok: false, item, error }` for each, in the items' order, so one failure loses none of the others' results and
  the page can say "3 booked, 2 refused" and why: `partition(results, (result) => result.ok)` splits them.
- `parseCsv` reads CSV as RFC 4180 writes it, strictly: a quoted field that never closes, or a stray double quote,
  is an error naming its line, rather than a guess that shifts every column after it.
- `readWorkbook` reads an Excel workbook's sheets with no dependency, from the bytes of an .xlsx, .xlsm, .xltx or
  .xltm, and gives a sheet's rows as text records with their row numbers, as `parseCsv` gives a CSV's. A workbook it
  cannot read, such as an .xls under another name or one protected with a password, is refused with the reason.

## Dates and securities

`@basis/ui/dates` works on Temporal's types, with no date library: plain dates are `Temporal.PlainDate`, and instants
come back as `Temporal.ZonedDateTime` in New York time. Every query takes a calendar and uses SIFMA's, the US bond
market's, unless it names the NYSE's or TARGET2's:

```ts
import {
  addBusinessDays,
  marketStatus,
  nyse,
  settlementDate,
  sifma,
  target2,
} from "@basis/ui/dates";

const tradeDate = Temporal.PlainDate.from("2026-07-02");
settlementDate(tradeDate); // 2026-07-06: T+1 on SIFMA's calendar, over Independence Day
settlementDate(tradeDate, { calendar: target2, days: 2 });
addBusinessDays(tradeDate, -3, { calendar: nyse });
marketStatus(Temporal.Now.instant()).state; // "open", "early-close" or "closed"
sifma.day(Temporal.PlainDate.from("2026-11-27")); // an early close at 14:00, "After Thanksgiving Day"
```

| Calendar  | Rules from        | Tested against                                                            | Session                   |
| --------- | ----------------- | ------------------------------------------------------------------------- | ------------------------- |
| `sifma`   | sifma.org         | SIFMA's published recommendations for every year from 1996 to 2027        | 08:00 to 17:00, New York  |
| `nyse`    | parallax's Rust   | the fixtures the Rust writes, 2000 to 2050, and nyse.com for 2016 to 2028 | 09:30 to 16:00, New York  |
| `target2` | the ECB, Dec 2000 | the ECB's six closing days, 2000 to 2050                                  | 07:00 to 18:00, Frankfurt |

A trade dated on a closed day is moved to the next business day before its cycle is counted, so a Saturday's trade
settles T+0 on Monday and T+1 on Tuesday. `relativeTime` counts a day on and more by New York's calendar, "yesterday"
for any time the day before, and `isStale` counts a threshold of weeks or months on it (`timeZone` for another).

Every option of `@basis/ui/dates`, `/numbers` and `/utils`, and of `createFormatter`'s format, takes `undefined` for
its default, as the components' props do, so an optional prop passes straight through under
`exactOptionalPropertyTypes`: `settlementDate(tradeDate, { calendar, days })` with either `undefined`.

Each calendar is its rules plus a dated list of exceptions, each with the notice behind it, since markets close on days
no rule foresees. `publishedThrough` is the last year the publisher
had confirmed when the calendar was written; later years follow the rules. SIFMA publishes no regular session hours,
only closes, so its 8 a.m. to 5 p.m. session is the US bond venues' convention, as the calendar's `session.source` says.

`@basis/ui/securities` checks CUSIPs, ISINs and SEDOLs and their check digits. Its `Cusip`, `Isin` and `Sedol` types
are made only by its checks: `parseCusip`, `parseIsin` and `parseSedol`, which return the identifier or the reason it
is not one, and `isCusip`, `isIsin` and `isSedol`, type guards. In a schema, a form's or a FileImport's, use
`cusipSchema()`, `isinSchema()` or `sedolSchema()`: each reads text as its parse function does, trimmed and in upper
case, parses to the branded type, and refuses with the parse function's reason, such as `"91282CRF1" is not a CUSIP:
its check digit should be 0; look for a mistyped character.`, where `z.string().refine(isCusip, "Not a CUSIP.")`
says only that. A ticker cannot reach a function that takes a `Cusip`:

```ts
import { cusipToIsin, parseCusip } from "@basis/ui/securities";

const reading = parseCusip(field.value);
if (reading.ok) {
  cusipToIsin(reading.value); // "US91282CRF04" for 91282CRF0
} else {
  showError(reading.reason);
}
```

`parseSecurityIdentifier` reads text that may be any of the three, telling them apart by their lengths, 9, 12 and 7,
and returns the identifier with its kind, as `SecurityPicker` does:

```ts
parseSecurityIdentifier("US91282CRF04"); // { ok: true, value: { kind: "isin", value: "US91282CRF04" } }
parseSecurityIdentifier("91282CRF1", ["cusip"]); // { ok: false, reason: '"91282CRF1" is not a CUSIP: ...' }
```
