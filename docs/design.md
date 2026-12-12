# The basis-ui design

basis-ui is the TypeScript sibling of [basis](https://github.com/jacobragsdale/basis): the packages the firm's web UIs
are built on, `@basis/ui` and its `@basis/ui/analytics` entry, shaped so that the agents that write nearly all of the firm's code
produce the same kind of UI repo every time, and checks, rather than people reading diffs, decide whether a change is
right. A basis-ui app talks to a basis API through [the contract on basis's design
page](https://github.com/jacobragsdale/basis/blob/main/docs/design.md#what-a-ui-can-rely-on). "basis-ui" is a
placeholder name.

This page is a map. Read it, then the page for the area you are changing:

| Page                                                  | What it decides, and when to read it                                                                         |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| [The problem and the scope](design/scope.md)          | Who basis-ui serves, its two packages and ctzd's surface: before adding to the library or changing an export |
| [The toolchain and the stack](design/toolchain.md)    | TypeScript, Oxlint and its rules, the libraries, the generated client, dependencies and versions             |
| [The preset's tasks and a UI repo](design/tasks.md)   | The `vp run` tasks, `verify`, the scaffolds, `upgrade`, the repo's files, the drift check and the hooks      |
| [Components](design/components.md)                    | Which components ship and why apps cannot restyle them; the data components                                  |
| [Numbers, dates and forms](design/numbers.md)         | Numbers as doubles, display formats, the inputs, the form fields and the utilities                           |
| [The app shell](design/shell.md)                      | Errors, sign-in, the sidebar, shortcuts and focus, and the user's preferences cookie                         |
| [The theme](design/theme.md)                          | The themes, their generator, tokens and scales, motion, type, and `checkTheme`                               |
| [Seeing the UI and testing](design/testing.md)        | Fixture mode, `vp dev`, `vp run shot`, route tests, axe, screenshots and the gallery                         |
| [Serving and deploying](design/serving.md)            | Precompression, the per-route budget, the bundle's size, and an app's own deploy                             |
| [Parallax, charts and Rust](design/parallax.md)       | Parallax in the browser, its limits, every chart, and where Rust runs                                        |
| [Facts and what is not yet verified](design/facts.md) | The checked facts the decisions rest on, and what still needs a Citrix desktop                               |
| [Decisions](decisions.md)                             | Each dated decision and each option decided against, newest first, with its reason and page                  |

A decision changes only when the maintainer says so, and the page that holds it changes in the same commit as the
code. [The roadmap](roadmap.md) gives the build order. [The agent trials](evals.md) records how agents of three sizes of model fared
building pages on the library, and what changed because of it.
