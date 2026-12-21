# @basis/ui

The firm's React components, app shell and Vite+ configuration, for desktop web apps that call a basis API. This guide
is for the person or agent building an app. Every component's own notes, with an example, are in its types: open its
`.d.mts` in `node_modules/@basis/ui/dist`, or hover its name in an editor.

`packages/showcase` in basis-ui's repo is a complete app to copy from. `packages/consumer` is the smallest one.

| Import                           | Holds                                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------------------ |
| `@basis/ui`                      | Components, icons, the app shell, sign-in, the API client's fetch, number and date display |
| `@basis/ui/analytics`            | `Grid`, `Pivot` and `Chart` for large tables; [its own guide](analytics/README.md)         |
| `@basis/ui/markdown`             | `Markdown`, which renders untrusted text safely                                            |
| `@basis/ui/editor`               | Monaco: `CodeEditor`, `DiffEditor`, `MarkdownEditor`, `MarkdownPreview`                    |
| `@basis/ui/numbers`              | Exact sums, tick rounding, Treasury 32nds                                                  |
| `@basis/ui/utils`                | `keys` and `mapValues`, which keep an object's key types                                   |
| `@basis/ui/testing`              | Testing Library, `renderApp`, `mockApi`, `checkRoutes`                                     |
| `@basis/ui/fixtures`             | Reading and serving fixture files                                                          |
| `@basis/ui/preset`               | `basisPreset`, `basisPlugins`, `basisTest` for `vite.config.ts`                            |
| `@basis/ui/styles.css`           | The theme and every component's styles                                                     |
| `@basis/ui/analytics/styles.css` | The analytics' styles                                                                      |

## Set up an app

You need Node 26 and Vite+ (`vp`). Apps run in Chrome and Edge 144 or later.

`package.json` needs these. basis-ui is on no registry: it installs from a tarball, as [Upgrade](#upgrade) says.

```json
{
  "type": "module",
  "scripts": { "dev": "vp dev", "build": "vp build", "test": "vp test" },
  "dependencies": {
    "@basis/ui": "file:./vendor/basis-ui.tgz",
    "@tanstack/react-query": "^5.106.1",
    "@tanstack/react-router": "^1.170.46",
    "react": "^19.3.1",
    "react-dom": "^19.3.1",
    "zod": "^4.6.7"
  },
  "devDependencies": {
    "@faker-js/faker": "^10.6.0",
    "@types/react": "^19.3.0",
    "@types/react-dom": "^19.3.0",
    "msw": "^3.0.4",
    "typescript": "7.0.2",
    "vite-plus": "1.5.0"
  }
}
```

The client generator brings an older TypeScript, so keep one with `overrides: { typescript: 7.0.2 }` in
`pnpm-workspace.yaml`. Forms also need `@tanstack/react-form`.

```ts
// vite.config.ts
import { basisPlugins, basisPreset, basisTest } from "@basis/ui/preset";
import { defineConfig } from "vite-plus";

export default defineConfig({
  ...basisPreset(),
  plugins: basisPlugins(),
  test: await basisTest(),
});
```

```json
{ "extends": "@basis/ui/tsconfig.json", "include": ["src", "vite.config.ts"] }
```

```css
/* src/styles.css: the second line only for an app with analytics */
@import "@basis/ui/styles.css";
@import "@basis/ui/analytics/styles.css";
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
  throw new Error("index.html has no #root element.");
}
createRoot(root).render(
  <StrictMode>
    <BasisApp router={router} signIn={signIn} />
  </StrictMode>,
);
```

`BasisApp` provides the query client, sign-in, theme, toasts, shortcuts and error display. Add none of these yourself.

## Commands

| Command               | Does                                                                                    |
| --------------------- | --------------------------------------------------------------------------------------- |
| `vp dev`              | Runs the app with no API, on [fixtures](#work-without-the-api), at a port of its own    |
| `vp check --fix`      | Formats, lints and type-checks. Run it after every change                               |
| `vp test`             | Runs the tests in headless Chromium; `BASIS_TEST_DOM=node vp test` runs them without it |
| `vp build`            | Writes `dist/`, with `.br` and `.gz` files beside the originals                         |
| `vp run client-pull`  | Regenerates the API client; see [Call the API](#call-the-api)                           |
| `vp run client-check` | Fails if the generated client doesn't match `openapi.json`                              |

A lint message that starts with `ERROR` ends with the fix. Do what it says; comments that turn a rule off are refused.

## Pages and the shell

A page is a route. Its `staticData` puts it in the sidebar, the breadcrumbs and the command palette (Ctrl+K).

```tsx
// src/routes.tsx
import { AppShell, TableIcon } from "@basis/ui";
import { createRootRoute, createRoute, lazyRouteComponent } from "@tanstack/react-router";

const rootRoute = createRootRoute({
  component: () => <AppShell appName="Workbench" environment="dev" />,
});

const positionsRoute = createRoute({
  component: lazyRouteComponent(async () => import("./pages/positions.tsx"), "PositionsPage"),
  getParentRoute: () => rootRoute,
  path: "/positions",
  staticData: { group: "Desk", icon: TableIcon, title: "Positions" },
});

const routeTree = rootRoute.addChildren([positionsRoute]);

export { routeTree };
```

Each page renders one `Page`, which holds its title, description and actions. Give it `layout="fill"` when a grid or
chart should take the window's height. Show several figures with `MetricStrip` or `StatCard`, a record's facts with
`DescriptionList`, and group content with `Card`.

- `usePageCommands` adds a page's commands to the palette. `useShortcut` binds a key while the page is shown.
- Style layout with Tailwind classes. Colours, radii and shadows come from the theme: use `bg-card` or
  `text-muted-foreground`, not `bg-zinc-100` or a hex value.
- A component renders as another element through its `render` prop. There is no `asChild`.

## Sign in

```ts
// src/sign-in.ts
import { fakeSignIn, windowsSignIn } from "@basis/ui";
import type { SignIn } from "@basis/ui";

const signIn: SignIn =
  import.meta.env.DEV || import.meta.env.MODE === "fixtures"
    ? fakeSignIn()
    : windowsSignIn({ tokenUrl: "https://sign-in.example.com/token" });

export { signIn };
```

`windowsSignIn` asks the firm's token endpoint for a JWT with the user's Windows account, keeps it in local storage,
sends it with every API request and renews it before it expires. Set `tokenField` if the endpoint names the token
something other than `token` or `access_token`, and `claims` if the token names the user's `id`, `name`, `email` or
`roles` otherwise. An app with no sign-in uses `anonymousSignIn()`.

`useUser()` gives the signed-in user or `null`. Use `useUser()?.roles` to choose what a page shows; the API still
decides what the user may do.

## Call the API

The client is generated from `openapi.json`, a copy of the API's document kept in the app's repo.

```sh
vp run client-pull ../positions-api v1.4.0                       # from a clone of the API's repo, at a tag
vp run client-pull https://positions.example.com/openapi.json    # from a deployed API
vp run client-pull                                               # from the openapi.json already here
```

It writes `src/api/generated`, which nobody edits. Import it through two files of your own:

```ts
// src/api/client.ts
/* oxlint-disable oxc/no-barrel-file -- the generated client's whole surface, which changes on every pull. */
export * from "./generated/client.ts";
export * from "./generated/model/index.ts";
```

```ts
// src/api/mocks.ts, for tests
// oxlint-disable-next-line oxc/no-barrel-file -- the generated handlers, which change on every pull.
export * from "./generated/client.msw.ts";
```

Pages call the generated hooks and never `fetch`, which the lint refuses. `QueryState` shows the loading, empty and
error states, so a page writes only the data's own:

```tsx
import { QueryState } from "@basis/ui";

import { useListDesks } from "#api/client.ts";

function DeskList() {
  const desks = useListDesks();
  return (
    <QueryState query={desks} emptyTitle="No desks yet">
      {(data) => data.map((desk) => <p key={desk.id}>{desk.name}</p>)}
    </QueryState>
  );
}
```

- A failed request throws an `ApiError` with the API's problem details. Test for one status with
  `isApiError(error, httpStatus.conflict)`, and show any error with `ErrorAlert`.
- A failed mutation raises a toast. Turn that off where the page shows the error itself:
  `useCreateDesk({ mutation: { meta: { errorToast: false } } })`.
- To use a live API in `vp dev`, set its address: `BASIS_API_URL=http://127.0.0.1:8000 vp dev`.
- Follow server-sent events with `apiEvents`, which sends the user's token and throws the same errors.
- Load a large Arrow table with `useDataset` and `arrowResponse`, as [the analytics guide](analytics/README.md) shows.

## Work without the API

`vp dev` answers `/api` from, in order: records in `.fixtures/` (real data, never committed), files in `fixtures/`, and
made-up data from the generated client. Commit one fixture for each request a page makes:

```json
{
  "format": "basis-ui-fixture/1",
  "operation_id": "bond",
  "recorded_at": "2026-11-07T12:00:00Z",
  "request": { "method": "GET", "path": "/bonds/ATL000A02" },
  "response": {
    "status": 200,
    "media_type": "application/json",
    "body": { "cusip": "ATL000A02", "coupon_rate": 0.0525 }
  }
}
```

- `path` leaves out `/api`. Query values go in `request.query`, as `{ "desk": ["rates"] }`.
- `request.body_match` answers only a request whose JSON body holds those values, so one `POST` can succeed and another
  be refused.
- An Arrow body goes in a file beside the fixture, named by `body_file`, or in base64 as `body_base64`, with
  `"media_type": "application/vnd.apache.arrow.stream"`.
- `vp dev` checks each file against `openapi.json` and shows any problem over the page.

`vp build --mode fixtures` builds a demonstration that needs no API. It must be served from `localhost` or over HTTPS.

## Forms

Use TanStack Form for state, a Zod schema for rules, and `Field` for layout. `submitTo` sends the parsed value and puts
the API's 422 errors on the fields they name.

```tsx
import {
  Button,
  ErrorAlert,
  Field,
  FieldError,
  FieldLabel,
  Input,
  UnsavedChangesGuard,
  errorsOnFields,
  submitTo,
} from "@basis/ui";
import { useForm, useSelector } from "@tanstack/react-form";
import { z } from "zod";

import { useCreateDesk } from "#api/client.ts";

const deskForm = z.object({ name: z.string().min(1, "Enter a name.") });

function DeskForm() {
  const creating = useCreateDesk({ mutation: { meta: { errorToast: false } } });
  const form = useForm({
    defaultValues: { name: "" },
    validators: {
      onChange: deskForm,
      onSubmitAsync: submitTo(deskForm, async (data) => creating.mutateAsync({ data })),
    },
  });
  const dirty = useSelector(form.store, (state) => state.isDirty && !state.isSubmitSuccessful);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit().catch(reportError);
      }}
    >
      <UnsavedChangesGuard when={dirty} />
      <form.Field name="name">
        {(field) => {
          const invalid = field.state.meta.isTouched && !field.state.meta.isValid;
          return (
            <Field data-invalid={invalid || undefined}>
              <FieldLabel htmlFor={field.name}>Name</FieldLabel>
              <Input
                id={field.name}
                value={field.state.value}
                aria-invalid={invalid || undefined}
                onBlur={field.handleBlur}
                onChange={(event) => {
                  field.handleChange(event.target.value);
                }}
              />
              {invalid ? <FieldError errors={field.state.meta.errors} /> : null}
            </Field>
          );
        }}
      </form.Field>
      <ErrorAlert
        error={errorsOnFields(creating.error, deskForm) === undefined ? creating.error : null}
      />
      <Button type="submit" pending={creating.isPending}>
        Create desk
      </Button>
    </form>
  );
}
```

`packages/showcase/src/pages/book-trade.tsx` is a longer form, with amounts, dates and a typed confirmation.

## Choose a component

| To                                         | Use                                                                |
| ------------------------------------------ | ------------------------------------------------------------------ |
| Choose one of a few options                | `NativeSelect` in a form; `ToggleGroup` or `Tabs` to switch a view |
| Choose one of many, with search            | `Combobox`                                                         |
| Choose several                             | `MultiSelect`, or `Checkbox` for a few                             |
| Enter an amount, a rate or a date          | `AmountInput`, `DatePicker`                                        |
| Show a table of up to a few hundred rows   | `Table`, whose headings can sort and whose rows can be selected    |
| Show a larger table, or group and total it | `Grid` or `Pivot` from `@basis/ui/analytics`                       |
| Draw a chart                               | `Chart` from `@basis/ui/analytics`                                 |
| Confirm something that can't be undone     | `AlertDialog`; `TypedConfirmDialog` when a mistake is costly       |
| Show details without leaving the page      | `Sheet` or `Dialog`; `Popover` or `HoverCard` for a few lines      |
| Say something worked                       | `toast`; `toastUndo` when it can be undone                         |
| Say something failed                       | `ErrorAlert` where the data would be; `toastError` for an action   |
| Show a state                               | `Badge`, or `StatusDot` in a dense table                           |
| Search or filter a list                    | `SearchInput`, with a `FilterChip` for each filter that is on      |
| Say how long ago something happened        | `RelativeTime`; `DateTime` for the time itself                     |
| Show a few headline figures                | `MetricStrip`, or `StatCard`, which can link to the page behind it |

Icons come from `@basis/ui` under Lucide's names, such as `TableIcon`. For one it does not export, add `lucide-react`
to the app's `package.json` and import it from there by name.

## Numbers and dates

An API sends numbers as doubles, rates as fractions and dates as ISO text. Keep them that way until they are shown. The
lint refuses `toFixed`, `Math.round` and `Intl` in an app.

```tsx
import { Bps, DateTime, Money, Num, Pct, Price32 } from "@basis/ui";

<Money value={1_234_567.89} currency="USD" />;
<Pct value={0.0525} />;
<Bps value={0.0125} />;
<Price32 value={99.515625} />;
<Num value={12_500} />;
<DateTime value="2026-10-30T20:15:00Z" />;
```

`numberText` gives the same text as a string. Add numbers with `sumPrecise` from `@basis/ui/numbers`. Business days,
day counts, accrued interest and yields belong to the API.

## Markdown, code and diffs

`Markdown` renders text from anyone: it drops scripts, styles, forms and embeds, and loads no image from another site
unless `externalImages="allow"`.

```tsx
import { CodeView, Markdown } from "@basis/ui/markdown";

export function Notes({ text }: { readonly text: string }) {
  return (
    <>
      <Markdown content={text} basePath="docs/README.md" />
      <CodeView code={'{"book": "rates"}'} language="json" />
    </>
  );
}
```

To edit, or to compare two files, use `@basis/ui/editor`, which is Monaco. Only an app that uses it installs it: run
`vp add monaco-editor@0.58.0`. Keep it in a lazy route, since it is a large download.

```tsx
import { DiffEditor, MarkdownEditor } from "@basis/ui/editor";
import { useState } from "react";

export function Compare({ before, after }: { readonly before: string; readonly after: string }) {
  const [note, setNote] = useState("");
  return (
    <>
      <DiffEditor original={before} modified={after} language="json" />
      <MarkdownEditor value={note} onChange={setNote} />
    </>
  );
}
```

`DiffEditor` is read-only without `onChange`. If Monaco can't be downloaded, the editors show their text with a button to
try again.

## Tests

```ts
// src/routes.test.ts: every route opens on its fixtures, with no error and no accessibility fault
import { checkRoutes } from "@basis/ui/testing";

import { routeTree } from "#routes.tsx";

checkRoutes(routeTree);
```

```ts
// src/pages/desks.test.ts
import { mockApi, renderApp, screen, userEvent } from "@basis/ui/testing";
import { afterEach, expect, test } from "vite-plus/test";

import { getListDesksMockHandler } from "#api/mocks.ts";
import { routeTree } from "#routes.tsx";

const api = await mockApi(getListDesksMockHandler([{ id: "d1", name: "Rates" }]));

afterEach(() => {
  api.reset();
});

test("opens a desk from the list", async () => {
  renderApp(routeTree, "/desks");
  await userEvent.setup().click(await screen.findByRole("link", { name: "Rates" }));
  expect(await screen.findByRole("heading", { name: "Rates" })).toBeDefined();
});
```

- `api.requests` lists what the app sent. A request no handler answers fails the test.
- `fixtureBody("trades.json")` gives a fixture's body to a handler.
- Name a test that needs layout, a canvas or real focus `*.browser.test.ts`; it runs only in Chromium.
- A test of a grid imports the app's `styles.css`.
- To test a page that reads roles, pass
  `renderApp(routeTree, "/limits", { signIn: fakeSignIn({ user: { id: "a", name: "A", roles: ["desk-head"] } }) })`.

## Serve the build

Serve `dist/` with `index.html` answering every route the app owns, `/api` sent to the API with the prefix removed, a
year's caching on `assets/`, and `no-cache` on everything else. `packages/showcase` has a `Dockerfile` and `Caddyfile`
that do this.

A Content-Security-Policy must allow the script in `index.html` by its hash, `worker-src 'self'` and
`'wasm-unsafe-eval'` for analytics, and `connect-src` for the API and the token endpoint. No app has run under one yet.

## Upgrade

1. Read [CHANGELOG.md](CHANGELOG.md) from your version up. Each breaking change shows the old code and the new.
2. Replace the tarball, change its version, and run `vp install`.
3. Run `vp check` and `vp test`. A removed name is a type error.

Behind the firm's proxy, set `NODE_EXTRA_CA_CERTS` to the proxy's root certificate before `vp install`.

If a component is missing or wrong, change it in basis-ui's repo rather than working around it in the app.
