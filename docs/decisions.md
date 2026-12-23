# Decisions

Choices still in force, newest first. [Design](design.md) says how things are now. Add an entry when a choice would
otherwise be reopened, and remove it when it stops being true.

## Decided

- **2026-12-21. Monaco stays**, for Markdown and for viewing files and diffs. It is heavy, and only an app that imports
  `@basis/ui/editor` loads it. A smaller editor of our own would be worse.
- **2026-12-21. Protobuf stays** between the page and the engine. It generates both sides' types from one description,
  and replacing it would be a large change with nothing to gain for an app.
- **2026-12-13. One theme, Ink**, in light and dark. A stored preference that names an older theme reads as Ink.
- **2026-12-13. Only what apps use.** The scaffolds, `verify`, `sync`, the docs command, codemods, the template package,
  stock charting and Excel export were removed. The commit before is tagged `pre-simplify`.
- **2026-12-12. A sign-in adapter reports a change of user** through `SignIn.onUserChange`, since a renewal can answer
  with another person.
- **2026-12-11. One package to install.** The analytics ship inside `@basis/ui`. Their build stays separate, so the rest
  can be built and tested without Rust.
- **2026-12-04. Desktop work apps only.** No phone layout, touch, Safari or picture components. The commit before is
  tagged `pre-work-scope`.
- **2026-11-13. Deploying is the app's.** It writes its own Dockerfile and pipeline.
- **2026-11-13. Sign-in is Windows authentication**, so the firm's backends share one system.
- **2026-11-13. A typed rate needs its unit**, since `25` once saved as 2,500% with no warning.
- **2026-11-11. Few screenshots.** A matrix of every component in every mode cost time on every change and caught little.
- **2026-11-09. The grid's target is 1,000,000 wide rows**, with no server and no threads.
- **2026-11-08. Nothing is summed by default**, since prices, yields, spreads and durations don't add.
- **2026-11-08. Builds are precompressed**, since large files served raw were slow.
- **2026-11-07. An API sends every number as a double**, and every rate as a fraction. The page rounds once, to show it.
- **2026-11-07. Compact is the default density.**

## Decided against

| Option                                           | Why not                                                                                 |
| ------------------------------------------------ | --------------------------------------------------------------------------------------- |
| A theme per app, or one the user edits           | Every app should look alike                                                             |
| Copying components into each app, as shadcn does | The copies drift, and a fix reaches none of them                                        |
| Recharts                                         | A second chart library means a second look and a second number formatter                |
| React Hook Form                                  | The React Compiler can't optimise it                                                    |
| Sonner                                           | Base UI has a toast                                                                     |
| React Aria as a second base                      | One base keeps components alike                                                         |
| Blur and backdrop filters                        | Citrix desktops draw on the CPU                                                         |
| Rust for components, forms or JSON               | Nothing to win: the browser's own parsing is native, and copying into WebAssembly costs |
| Decimal strings for API numbers                  | One number type for the whole firm; the engine sums exactly inside                      |
| Rejecting unknown fields in an API's answer      | A page and its API deploy separately, so a new field would break the page               |
| A server for the analytics                       | The browser holds the data; every app would have had to deploy one                      |
| Starting fixture mode from the app's own code    | Every app would carry the same lines, and one without them would call nothing           |
| typescript-eslint, and `@hey-api/openapi-ts`     | Oxlint (type-aware) and Orval already cover both without legacy TS compiler-API shims   |
| Prettier, Bun                                    | Vite+ already formats, installs packages and manages Node                               |
| Storybook's visual tests, Argos, Lost Pixel      | They need an outside service or are no longer maintained                                |
