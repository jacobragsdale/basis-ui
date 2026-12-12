# The preset's tasks and a UI repo

Part of [the basis-ui design](../design.md). [The decisions](../decisions.md) give each decision's date and reason.

## What a developer sees

| Command                         | What it does                                                                                                                                                                                                                                                                                                             |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `vp check`                      | Formatting, linting and type checking together                                                                                                                                                                                                                                                                           |
| `vp test`                       | The Vitest suites, in Vitest's browser mode with the Playwright provider                                                                                                                                                                                                                                                 |
| `vp dev`                        | The app in fixture mode, on a free port per git worktree, with no backend                                                                                                                                                                                                                                                |
| `vp run verify`                 | Formats the app, unless in CI, then every check, each stage to its end, then one summary, or with `--json` one line of JSON: sync, client, fixtures, config, lint, types, tests, build, budget and suppressions; `--stage NAME` runs some; `--log` sums up the runs its log holds; screenshot comparison in WSL, not yet |
| `vp run shot ROUTE`             | Starts and stops its own `vp dev` for a screenshot of a page or of every route, its accessibility tree, console errors, requests to `/api` and their sources, and axe's check; steps before it, and a comparison with baselines                                                                                          |
| `vp run new KIND NAME`          | A page made from an operation in `openapi.json`, `table`, `page` or `form` with `--operation ID`: the page, its test, a fixture and its route, which pass `vp run verify` as written                                                                                                                                     |
| `vp run fixtures`               | `check`: every fixture against `openapi.json`, as `verify` checks them; `new OPERATION [--status N]`: a fixture whose body the schema accepts; `show NAME [--sum C --by C]`: what a body holds                                                                                                                           |
| `vp run budget`                 | The build, then each route's JavaScript and CSS, gzipped, opened signed in, against the budget the app's `vite.config.ts` gives it                                                                                                                                                                                       |
| `vp run dev-stop`               | Stops the `vp dev` this app recorded, by its process id, for an agent that started one to drive the app with Playwright                                                                                                                                                                                                  |
| `vp run client-pull`            | Copies the API's `openapi.json` from the API repo at a tag, or from a deployed API, and regenerates the client                                                                                                                                                                                                           |
| `vp run client-check`           | Whether the generated client still matches the repo's `openapi.json`: a task of its own, since an app cannot add a step to `vp check`                                                                                                                                                                                    |
| `vp run review`                 | A pull request's summary: the client's diff, the versions, the count of comments that turn a check off, the commit that was checked, and the verify runs that failed on the way to it; screenshot diffs, not yet                                                                                                         |
| `vp run sync`, `vp run upgrade` | Rewrite the framework's files from the installed version; update `@basis/ui` on a clean tree, print the changelog between, sync, run the releases' codemods and check, `--dry-run` to see it, or `--continue` to finish it                                                                                               |
| `vp run doctor`, `vp run docs`  | Check the desktop's setup and print the fix for each problem; print the installed version's docs: one entry of the catalogue, an icon, a README section, an operation of the app's API, or a search of them all                                                                                                          |

`vp run upgrade` reads the new version's `CHANGELOG.md`, whose headings are `## Unreleased` and `## VERSION - DATE`,
newest first, and runs the codemods it ships, each a module of `src/codemods/VERSION/` that turns an app's file into
its new text, found by Oxc's parser from `vite-plus` rather than a codemod library, oldest release first. It runs
them after `vp run sync` and before `vp run verify`, so verify judges the app as the upgrade leaves it, and a dry run
installs the new version outside the app to read both, changing nothing. It refuses a tree with changes not
committed, so the upgrade is a diff of its own, and an app linked to basis-ui's workspace, which moves with it. Sync
installs again after it writes the framework's files, and moves the app's exact pins on `vite-plus` and `typescript` to
the versions the new release peers on and overrides, so verify runs on what the lockfile installs. Each step that passes,
of install, sync, codemods and verify, is recorded in the clone's git folder: one that fails names the steps that ran and
those that did not, and `vp run upgrade --continue` runs the rest, or the developer undoes the upgrade, which began on a
clean tree, with git. A codemod that cannot change a file is named, and the others' changes are written all the same.

`vp run verify` is the one verdict an agent or a hook asks for, and the one command an agent runs after a change. It
is not read-only: it first formats each file `vp fmt --list-different` names, with `vp fmt --write`, and says which in
one line, since formatting was the stage that failed most often in the first round of agent trials, 18 runs, each
failure a run that told the agent only to run `vp check --fix` and run verify again. Where what is checked must be
what was written, it writes nothing: in CI, where `CI` or Azure Pipelines' `TF_BUILD` is set, and in the hooks, which
pass `--no-format`, so a file left unformatted fails there as before. It runs every stage to its end rather than stopping
at the first failure, so one run shows everything left to fix, and gives each failure as the stage's existing `ERROR`
line, with the file and line where the tool gives them. Each tool is read through its own machine format: Oxlint's and
Vitest's JSON reporters, `tsc --pretty false`'s line a diagnostic, `vp fmt --list-different`'s file a line, and the
error object Vite's `build()` throws, run in a Node of its own; no output is read through its colours. `--json` prints
`{ok, stages: [{name, ok, ms, errors: [{file, line, rule, message, fix}]}]}`, the type `VerifyReport` the preset
exports, on one line, since `vp run` prints the command above it. The lint stage leaves the compiler's errors, which
the lint's type check also reports, to the types stage, so a type error is reported once. The stages run one at a
time, since the tests, the build and the budget each take every core. An app ctzd writes holds none of the framework's
files, so its sync stage has nothing to check, and the rest hold it as they hold a UI repo. `check-full`, its name
until step 6.8.4, stays as an alias that says so, since ctzd's apps or a hook may still call it. Each run appends a
line, and one for each failure, to `basis-verify-log.jsonl` in the clone's git folder, never committed, so the checks
that cost an agent repeated runs can be counted: `vp run verify --log` sums it up by stage and rule, and an evaluation
harness reads it as it is. Writing it never fails a run.

The `vp run` tasks come from `@basis/ui`'s preset, which an app's `vite.config.ts` spreads in, so every UI repo has the
same ones. `verify`'s `tsc --noEmit`, from the app's installed TypeScript, is what type-checks the generated client:
`vp check` lints around `src/api/generated`, so a type error there, such as one an upgrade of `@basis/ui`'s mutator
causes, would pass it. As in basis, every file `vp run sync` writes opens with a line saying that basis-ui manages it,
the drift check fails when someone edits one, and every failure is one line that starts with `ERROR`, gives the reason
and ends with the fix.

A UI repo is made with `vp dlx @basis/create NAME`: `@basis/create`'s own creator, plain Node with no dependency,
copies its template into the folder NAME, names the package and the page after it, and runs `git init`. Vite+ 1.5.0's
`vp create` does take a template from a package, but rewrites every app it makes, with no flag to stop it: a `vite`
catalog and `peerDependencyRules` in `pnpm-workspace.yaml`, `fmt` and `lint` blocks in `vite.config.ts`, and
`vite-plus` as `catalog:`, which the drift check refuses at once, so the fallback this page named is the way.
`@basis/create` names no `createConfig`, and `vp create @basis:app` offers nothing.

`vp run new table|page|form NAME --operation ID` starts a page from an operation, so an agent begins from code that
passes the app's checks: the page, from the schema of the rows or the object a GET answers or of the body an operation
takes, in a `Page`, with each number by its display format, a DataTable for a table, QueryState over a card for a page, and the
generated Zod schema under TanStack Form for a form; its test, on `@basis/ui/testing`, a form's with a second test of
the API's 422 where the operation declares one; a fixture, unless one of the operation's answered with a 2xx is there
already, whose body the test then takes and whose path the page opens at, a refusal beside a new success given its own
body to match; and its route in `src/routes.ts`, at `--path` where given, with a plain icon of its kind where the
sidebar lists it. Agent trials on 2026-12-05 rewrote every scaffold they used, so what it writes is held to what they
changed: a test that finds one element on any fixture, labels that keep `CUSIP`, a rate on `rateSuffixes`, a page in
a `DescriptionList`. It proves itself on a second
document as well as the example's, so that what it writes passes `tsc` and the lint for integer and choice path
parameters, optional and nullable fields and text with quotes and braces. It formats what it writes with `vp fmt`, never overwrites a file
without `--force`, and refuses what it cannot make, a dataset route's rows, which are parallax's grid's, or an
operation whose query a page would have to choose, with what to do instead.

## A UI repo

| Path                                                           | Holds                                                                                                                                      |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/`                                                         | The app's routes, pages and components                                                                                                     |
| `openapi.json`                                                 | The pinned copy of the API's document, which the client is generated from                                                                  |
| `fixtures/`                                                    | Synthetic responses for fixture mode, in git, in the record format `basis records export` writes                                           |
| `.fixtures/`                                                   | Records exported from a basis API's run store by `basis records export`, which git ignores because they hold client data                   |
| `Dockerfile`, `Caddyfile`, `.dockerignore`                     | The app's own image, which serves the built files with Caddy: the template's is a starting point, and the app writes its pipeline          |
| `AGENTS.md`, `CLAUDE.md`, `.agents/skills/`, `.claude/skills/` | The agent files, as basis writes them: `AGENTS.md` a short map, `CLAUDE.md` containing `@AGENTS.md`, and the skills copied for Claude Code |
| `.vite-hooks/`, `.gitattributes`, `.gitignore`                 | Vite+'s commit and push hooks, LF line endings on Windows and in WSL alike, and the ignored files, `.fixtures/` among them                 |

`.gitignore` is a framework file, so no app drops `.fixtures/` from it; it names what the framework's own tools and an
editor write, and a file of the app's own is ignored by a `.gitignore` in its folder. The app's own configuration is
held to the framework's lines too, since a probe on 2026-11-09 declared a colour, a utility and a class in an app's
stylesheet and the lint passed them: the drift check, `vp run sync --check`, fails when `src/styles.css` holds more than
the import of `@basis/ui`'s stylesheet, and of `@basis/ui/analytics/styles.css` for a runtime analytics import, when `tsconfig.json`
is more than the lines that extend the strict tsconfig, and when `vite.config.ts` is more than the preset, its plugins
and its tests, with the app's own budget and `basisTest({ browser: false })` allowed; `vp run sync` writes the first
two, and the third when it is missing. It also holds `package.json` to the packages an app may use, a list in the preset
that a new dependency joins with the maintainer's approval, and refuses by name, with what replaces each, the libraries
[Decided against](../decisions.md#decided-against) names and those `@basis/ui`'s utilities replace. ctzd writes these files by hand and
never runs `vp run sync`, so the lint's own checks are what bind its apps.

## Gates without CI

Every UI repo has Node, so basis-ui uses Vite+'s own hooks: `vp config`, run from the repo's `prepare` script, installs
them on every `vp install`. The commit hook runs `vp staged`, which formats and lint-fixes the staged files, then `vp
run verify --no-format`'s stages that take seconds, sync, config, lint, types and suppressions, about 3 s in `packages/example`;
the push hook runs `vp run verify --no-format`, every stage, the tests in the browser, the build and the budget among them, about
18 s there. A commit hook that ran the browser suite, as `vp check` and `vp test` did, took 14 s, which is what sends
an agent to `--no-verify`. `vp run review` writes the pull request's summary, so a
reviewer judges screenshots and the client's diff rather than lines of agent-written code; until an app keeps
baselines, the summary asks for a `vp run shot` of each page instead of a diff. A hook can be skipped with
`--no-verify`, so until CI exists the gates are only as strong as the hooks; an app's own pipeline that runs `vp run
verify`, and a branch policy on `main` that requires it, turn the checks into the gate the day the firm builds CI.
