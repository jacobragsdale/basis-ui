# Facts and what is not yet verified

Part of [the basis-ui design](../design.md). [The decisions](../decisions.md) give each decision's date and reason.

## Facts behind the decisions

Each fact was checked on 2026-11-06 against the source named, unless it says secondhand.

| Fact                                                                                                                                                                                                                                                                                                                              | Source                                                          |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| typescript-eslint 8.72 peers on `typescript <6.1.0`; its maintainers closed TypeScript 7 support as not planned (issue #12518) while TypeScript 7.1's API is in progress (issue #10940)                                                                                                                                           | npm registry; GitHub issues                                     |
| TypeScript 7.0.2 is npm's `latest` (2026-07-08); 7.1.0-beta shipped 2026-10-20; the 7.1 plan dates the RC 2026-11-10 and stable 2026-11-24                                                                                                                                                                                        | npm registry; microsoft/TypeScript#63703                        |
| Oxlint's type-aware mode needs TypeScript 7 and covers 59 of typescript-eslint's 61 type-aware rules; its JS plugins are alpha and cannot use type information                                                                                                                                                                    | oxc.rs docs                                                     |
| Vite+ is MIT-licensed and bundles Vite, Rolldown, Vitest, Oxlint, Oxfmt, tsdown and a task runner; it ships commit hooks through `vp config` and `vp staged`                                                                                                                                                                      | viteplus.dev; GitHub release v1.5.0                             |
| Cloudflare announced on 2026-06-04 that it was acquiring VoidZero, which says its tools remain open source and MIT-licensed                                                                                                                                                                                                       | voidzero.dev; the acquisition date is secondhand                |
| React Compiler 1.0 was released 2025-10-07                                                                                                                                                                                                                                                                                        | react.dev                                                       |
| orval 8.46 generates TanStack Query hooks, Zod schemas and MSW mocks; since 8.45 its `@orval/zod` and `@orval/hono` depend on `typescript` 6.0.3, which a pnpm override replaces; @hey-api/openapi-ts 0.99, which FastAPI's own full-stack template uses, lists `typescript` as a peer                                            | npm registry; fastapi/full-stack-fastapi-template               |
| Playwright's docs warn that rendering varies by operating system, version, settings and hardware, and advise making baselines where they are compared                                                                                                                                                                             | playwright.dev                                                  |
| Bun has no browser mode in `bun test`; Anthropic acquired Bun on 2025-12-03                                                                                                                                                                                                                                                       | bun.com; anthropic.com                                          |
| shadcn/ui made Base UI its default in July 2026, with Radix still supported                                                                                                                                                                                                                                                       | ui.shadcn.com changelog                                         |
| shadcn/ui added React Aria as a component base, and a Toast for Base UI projects, in July 2026; its theme tokens are OKLCH CSS variables, redefined under `.dark`                                                                                                                                                                 | ui.shadcn.com changelog and theming page                        |
| `@shadcn/lint` 0.2.5 (2026-11-02) runs on ESLint or as an Oxlint JS plugin on Oxlint 1.80 or later; its rules are `no-restyle`, `no-raw-colors`, `no-arbitrary-values`, `no-inline-styles`, `no-unknown-classes` and `require-static-classes`                                                                                     | npm registry; github.com/shadcn-ui/lint                         |
| Vite+ 1.5.0 pins `oxlint` 1.91.0 and `@oxlint/plugins` 1.91.0; its lint configuration lives in `vite.config.ts`'s `lint` block, which takes `jsPlugins`, `typeAware` and `typeCheck`                                                                                                                                              | npm registry; viteplus.dev/guide/lint                           |
| Oxlint's JS plugins have been alpha since 2026-03-11; no stable release was found                                                                                                                                                                                                                                                 | oxc.rs blog; the absence of a stable release is secondhand      |
| The React Compiler's lint lists React Hook Form's `useForm` as an incompatible library, because the compiler memoizes what `watch()` returns                                                                                                                                                                                      | facebook/react issue #29144 and pull request #35465, secondhand |
| Parallax's wasm build was 5.0 MB, or 1.07 MB gzipped, before export moved in, and is 1.01 MB brotli with it; Recharts 3.10.1's line and bar charts bundle to 408 kB minified, or 118 kB gzipped, without React                                                                                                                    | Measured here on 2026-11-06 and in spike 0.3                    |
| Chromium's CDP CPU throttling does not reach Web Workers, so throttled figures for a worker-held engine need a CPU quota on the whole browser                                                                                                                                                                                     | Spike 0.3                                                       |
| Parallax's engine holds about four times a table's Arrow size in memory, and an xlsx written in wasm about 190 bytes a cell, which WebAssembly never returns                                                                                                                                                                      | Spike 0.3                                                       |
| orval 8.46's MSW mocks pick an enum field's value from `Object.values` of its Zod schema, which is no value of the enum, so a generated response with an enum failed its schema until `client-pull` rewrote the picks to the enum's `options`; its Arrow mock is 1 to 64 random bytes                                             | Measured here on 2026-11-07, and in spike 0.2                   |
| orval 8.46's MSW mocks write a property left out of `required` as a pick between a value and `undefined`, which a model's optional property refuses under `exactOptionalPropertyTypes`, so the generated client failed `tsc` until `client-pull` rewrote the pick to leave the property out                                       | Measured here on 2026-11-13                                     |
| orval 8.46's MSW mocks write `time`, `time-local` and `date-time-local` as random letters, and a `pattern` through `faker.helpers.fromRegExp`, which writes `^`, `$` and `\d` as they stand, so those mocks failed the client's own schema until `client-pull` gave the formats mocks and a pattern the text `textMatching` makes | Measured here on 2026-11-13                                     |
| With its limits lifted in a copy of the built demo, parallax's engine at commit `bda50ad` loaded 2,000,000 trades, 608 MB of Arrow; its time and memory grew in a straight line with rows, and scrolling held a 16.7 ms frame at every size                                                                                       | Measured here on 2026-11-09, with the GPU off                   |
| 1,000,000 trades, 304 MB of Arrow, drew their first rows in 2.5 s with 1.9 GB of browser memory, and in 9.9 s with 1.7 GB under spike 0.3's CPU quota, where a first sort of a text column took 2.4 to 2.7 s                                                                                                                      | Measured here on 2026-11-09, with the GPU off                   |
| The grid parallax replaces, DevExpress's, manages about 200,000 rows                                                                                                                                                                                                                                                              | The review of 2026-11-09, secondhand                            |
| A Citrix session has about 4 virtual CPUs and 16 GB                                                                                                                                                                                                                                                                               | The maintainer on 2026-11-09, secondhand                        |
| On a canvas, Inter's digits are proportional: `1111111111` is 50 pixels wide and `0000000000` 80, where the DOM's `tabular-nums` gives 80 for both                                                                                                                                                                                | Measured here on 2026-11-09                                     |

## Not yet verified

Each item is a spike in [Phase 0 of the roadmap](../roadmap.md#phase-0-spikes), or step 6.10, which runs spike 0.3's
Citrix repeat on the new engine:

- that `vp` installs on a Citrix desktop without admin rights, on Windows and in WSL, and installs from the internal npm
  feed;
- that Vite+'s hooks install on a fresh clone on Windows and in WSL (they do on Linux; Vite+ issue #2252 reports a
  case where they do not on Windows);
- that screenshots of the same page match between two Citrix desktops' WSL setups;
- that a Citrix session has about 4 virtual CPUs and 16 GB, as the maintainer reports, and how much memory its tab may
  use;
- that 1,000,000 wide rows load, sort and scroll within the budgets on a Citrix desktop, and so the limit in bytes that
  step 6.3.9 sets (step 6.10);
- how long parallax's wasm takes to download, compile and draw a first chart on a Citrix desktop (the same repeat);
- whether a Citrix desktop's display scaling leaves the canvases' text and rules sharp, and whether Windows has its
  animations turned off there (step 6.10);
- that the firm's Chrome and Edge are version 144 or later, the first to ship `Temporal`, which the dates module uses;
  the canvas's tabular digits need 139, for a `font-feature-settings` descriptor in `@font-face` (step 6.4.1). In an
  older browser the app's modules fail as they load, so the head script, which runs before them, puts a line in the
  page that names the version needed and the one it found (the probe page of step 6.10 reports the version);
- that the firm's apps share a parent domain, for the cookie that holds the mode, density, motion and theme.
- that a desktop reaches Playwright's download site for its Chromium, or a mirror `PLAYWRIGHT_DOWNLOAD_HOST` names:
  without one, `vp test` runs in a Node DOM with `BASIS_TEST_DOM=node`, and on Windows `vp run shot` and the budget use
  Edge;
- the real Negotiate (Kerberos) handshake against the firm's token endpoint in Chrome and Edge on a Citrix desktop
  (tests here use `simulatedTokenEndpoint`, which runs no Kerberos);
- the size of a real Kerberos ticket and issued JWT for a user in 275+ nested Active Directory groups;
- the firm's real token endpoint address, response format, and JWT claim names (`defaultClaims` holds defaults until
  verified against the firm's endpoint);
- the firm's real ingress and proxy request-header size limits (whether 8 kB or another limit returns 400 or 431 when a
  token carries raw directory groups).
