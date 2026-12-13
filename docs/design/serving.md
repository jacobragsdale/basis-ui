# Serving and deploying

Part of [the basis-ui design](../design.md). [The decisions](../decisions.md) give each decision's date and reason.

## Serving the build

WebAssembly requires an explicit per-route allowance, in gzipped kB. The browser budget counts requests from
workers too. A page that needs analytics can set `{ css: 33, js: 550, wasm: 1600 }`. Other pages default to zero
for WebAssembly. The shell loads the command palette and keyboard help on first use while registering shortcuts
immediately. The booking page loads its confirmation when the ticket passes local validation.

`vp build` writes a `.br` and a `.gz` beside every built file over 1 KB that compression helps, so whatever serves the
UI, basis-api or the image the app builds from the template's Dockerfile, sends the precompressed file the browser
accepts rather than the raw one, with `Cache-Control: immutable` for the hashed assets and `no-cache` for `index.html`.
Brotli runs at quality 11, or 9 for files over 1 MB, where 11 took 7 s on parallax's wasm for 13% less; the step adds
tenths of a second to a build. In `vp dev`, `basisPlugins()` also compresses compressible responses over 1 KB on the fly
(brotli quality 4 or gzip level 4, skipping event streams and tiny replies) and pre-bundles `@basis/ui` and the runtime
subpaths the app imports via `optimizeDeps.include`, so remote or linked-workspace dev sessions neither fan out into
hundreds of unbundled module requests nor push uncompressed JS and WebAssembly over the wire.

An app loads only the parts of `@basis/ui` it uses. The package builds one module for each of its own, declares only
its stylesheets and worker as side effects, and declares `cva` free of them, so an app's bundler drops every component the app
does not import. Built as one module, it had cost an app of one card all of it. Each app gives its routes a budget, the
kilobytes of JavaScript, CSS and WebAssembly, gzipped, that opening one may load, and `vp run budget` opens each route of the
build in headless Chromium and fails the one that loads more, lazy chunks and workers included. It opens each as a
signed-in user does, answering the production build's token request with a stand-in user's token and `/api` from
`fixtures/`, and fails a route whose page never showed. Until step 9.17 (2026-12-05) it did neither: the template's
production sign-in failed in the headless browser, the app showed its error page, and every route weighed the shell
alone, 243.5 kB, while its pages loaded up to 284 kB, so budgets set from it were wrong in every app. A route the
budget does not name inherits the largest JavaScript and CSS allowances, so a page the scaffold adds needs no step, and the
failure names the line to add; an `ERROR` for every unnamed route would have failed the scaffold's own output. A
route over its budget names its largest scripts and what grew since it last passed, kept in the app's
`node_modules/.cache/basis-ui/budget.json`, since agents spent runs stashing their change to find what had. The template loads
each page with a lazy import, so a page's code, and `@basis/ui/analytics` with it, loads only when the page opens. The
review of 2026-11-09 asked for under 200 kB of JavaScript, before gzip, for `packages/consumer`'s one card, and it is
not met: the card loads 543 kB, 176 kB gzipped, where it loaded 558 kB, 180 kB gzipped, as one module, because React
DOM alone is 207 kB of it, and Zod, the router, Base UI and TanStack Query, which every app's shell uses, most of the
rest; `@basis/ui`'s own part fell from 60 kB to 47 kB. Its CSS is every class `@basis/ui`'s components and shell use,
since `@basis/ui/styles.css` points Tailwind at their built modules, whether the app renders them or not, and the
themes' variables. Tailwind scanned the whole build until step 9.8 (2026-12-04), the preset's Node code, the testing
helpers and the declarations' doc comments included; scanning only `dist/components` and `dist/shell` took the card's
stylesheet from 161.4 kB, 27.2 kB gzipped, to 160.2 kB, 27.0 kB gzipped, against a budget of 30, and dropped only
classes that no component draws. With Ink, the fifth theme, the example's stylesheet grew from 29.5 to
30.9 kB gzipped and the consumer's measures 30.8 kB. Both allow 32 kB. The template and showcase also include
parallax and allow 33 kB, with the showcase at 32.3 kB. The whole palette shipped together so changing themes never
required a network request. Since [2026-12-13](../decisions.md#decided) Ink is the only theme, and the committed
`theme.css` fell from 69.5 kB to 21.5 kB before compression; the budgets above were not measured again. The consumer's JavaScript already weighed 191.5 kB before Ink, over its 180 kB target.

## Deploying

`vp run sync` managed the four deploy files until [2026-11-13](../decisions.md#decided) and now hands them to the app:
one that opens with basis-ui's header loses that line on the next sync and is never written or checked again. The
template keeps the Dockerfile, Caddyfile and `.dockerignore` as a starting point, and has no pipeline, since the one it
had was never run.

A UI and its API sit behind one host on the AKS cluster, the ingress routing `/api` to the API, so the browser makes no
cross-origin calls. Where that routing is not possible, the API declares the UI's origin as one it allows.
