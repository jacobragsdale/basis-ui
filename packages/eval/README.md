# @basis/eval

Agent trials for basis-ui. Each trial gives a headless Claude Code agent one task in a fresh app built on the packed
`@basis/ui` and `@basis/parallax` of a commit. A hidden check and `vp run verify` then grade what the agent built. The
package is private and is never published.

Everything the harness makes goes under `~/.cache/basis-ui-evals`, or under `$BASIS_UI_EVALS` when that is set:

| Folder                           | What it holds                                                                                                     |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `tarballs/COMMIT/`               | The commit's packed `@basis/ui`, `@basis/parallax` and `@basis/create`, and the pnpmfile that installs them       |
| `base/COMMIT/`                   | The base app, `desk-ui`, and `base/COMMIT.json`, written last, once the app passes `vp run verify`                |
| `trials/STAMP-TASK-MODEL[-TAG]/` | `app/`, `trial.json`, `transcript.jsonl`, `agent.stderr.log`, `agent.diff`, `check-report.json` and `result.json` |
| `prove/COMMIT/TASK/`             | The apps `prove` checked, kept so they can be read                                                                |

## Run a round

From a clean checkout of the commit to try, in this package's folder:

```sh
node scripts/base.ts                    # build, pack and make the base app (once a commit)
node scripts/prove.ts --verify          # each check fails on the base app, passes the reference, holds on each variant
node scripts/round.ts --models haiku,sonnet,opus --tasks all --tag TAG
node scripts/report.ts --tag TAG --out report.md
```

Each command also runs as `vp run @basis/eval#NAME -- ARGS`. The report's ERROR lines are those the agent was shown by
the commands that check the app, `vp run verify`, `vp test`, `vp check`, a build and `vp run shot`, not the README's
examples that `vp run docs` prints; and a verify run whose build failed counts its budget stage as not run, not
failed. A round is safe to run again. It skips a pair that has a `result.json` for the same tag and commit, and it
grades a trial whose agent ended but was never graded.

`--repeat N` runs each task and model N times, to see how much a result varies. Each repeat is a trial of its own:
its folder ends in `-r2`, `-r3` and so on from the second, its `trial.json` and `result.json` say `"repeat": 2`, and a
round run again skips each repeat already graded. The report shows each repeat as a row, its model numbered, such as
`opus #2`. A result graded before rounds repeated is the first repeat.

A trial graded before grade counted [obsolete React idioms](#obsolete-react-idioms) shows a dash for them in the
report. To count them without running verify or the hidden checks again:

```sh
node scripts/regrade-idioms.ts --tag TAG             # every graded trial of the tag
node scripts/regrade-idioms.ts --tag TAG TRIAL_DIR   # one trial
```

It rewrites only the `idioms` key of each `result.json`. It is safe to run while a round is still writing other
trials: it skips a trial that has no `result.json` yet, reads each app's git without taking git's lock, and writes
each `result.json` to a file beside it, then renames that file over it.

A round's trials can be graded again with the checkout's hidden checks, after a check is fixed, without running an
agent again:

```sh
node scripts/grade.ts --recheck --tag TAG             # every graded trial of the tag
node scripts/grade.ts --recheck TRIAL_DIR             # one trial
node scripts/report.ts --tag TAG --out regraded.md
```

It runs each trial's check as grade does, in its app on the base app of the trial's commit, with this checkout's
`tasks/`, and writes its report to `check-report-recheck.json`. It does not run verify or read the diff, and it leaves
the agent's app and transcript as they were: the check is in the app's `src/__eval__/` only while it runs, as in
grade. In `result.json` it replaces `check`, keeps the first grading's under `check_first`, which a later recheck
keeps too, and records the checks' commit as `check_commit` (`(dirty)` when git holds changes to them). It also reads
the transcript and the verify log again, the log up to the agent's end, so that what the report counts from them
follows the checkout's scripts. The report shows a changed verdict beside the first, as `pass (first FAIL (1))`, lists
each trial graded again that changed or still fails, and counts both in its totals.

`BASIS_EVAL_GATE` names a command that grade's and prove's `vp run verify` and `vp test` run under, such as a host's
memory gate. `CARGO_BUILD_JOBS` (1 by default) and `CARGO_TARGET_DIR` reach parallax's Rust build.

## Commands

| Command          | Arguments                                                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `base`           | `[--force]`                                                                                                                          |
| `trial`          | `--task ID --model haiku\|sonnet\|opus [--tag TAG] [--turns 150] [--minutes 30] [--memory 8G] [--commit C] [--repeat N]`             |
| `grade`          | `TRIAL_DIR`, or `--recheck --tag TAG [TRIAL_DIR]`, or `--recheck TRIAL_DIR`                                                          |
| `regrade-idioms` | `--tag TAG [TRIAL_DIR]`, or `TRIAL_DIR` alone                                                                                        |
| `round`          | `[--models LIST] [--tasks all\|LIST] [--tag TAG] [--concurrency 1] [--turns N] [--minutes N] [--memory M] [--commit C] [--repeat 1]` |
| `report`         | `[--tag TAG] [--commit C] [--out FILE]`                                                                                              |
| `prove`          | `[--task ID]... [--verify] [--commit C]`                                                                                             |

## The agent

`trial` runs `claude -p` in the trial's app, in a systemd user scope with `MemoryMax` and no swap. The agent gets the
shell, the file tools and the app's project skills. It gets no web tools, no subagents, no MCP servers, no user settings
or memory, and no session saved to disk. It stops at the turn limit, or when the wall clock runs out, which stops the
scope and every process in it. Inside the scope `bwrap` gives the agent a process namespace of its own, over the
host's files as they are: trial agents stop the dev server they started with `pkill -f "vp dev"`, which would otherwise
stop every other `vp dev` on the host. So `trial` needs `bwrap` as well as `systemd-run --user`.

## Tasks

Each folder of `tasks/` is one task:

| File         | What it is                                                                                 |
| ------------ | ------------------------------------------------------------------------------------------ |
| `task.md`    | The prompt, word for word                                                                  |
| `setup/`     | Laid over the base app before the trial, when a task needs it                              |
| `api/TAG/`   | Each a version of the API, committed and tagged in a `desk-api` repo beside the app        |
| `check/`     | The hidden check, copied into `src/__eval__/` only to grade, with `tasks/check-helpers.ts` |
| `reference/` | A solution that `prove` lays over the base app. It is never copied into a trial            |
| `variants/`  | Other apps `prove` checks, each a folder laid over the reference: see below                |
| `defects/`   | For a task that plants defects, each defect's files, one folder a defect                   |

A check tests what a user sees, through roles and visible text, so it passes whatever way an agent builds the page. It
answers the API with `checkApi` from `tasks/check-helpers.ts`: its own handlers first, then, for any `GET` none of them
answers, the app's own fixtures and orval's generated handlers, as the app's own tests answer it, so a page that also
reads the desks or searches the bonds still loads; any other request no handler answers fails the check.

Each folder of a task's `variants/` holds `files/`, laid over the app once the reference is and put back after, and a
`variant.json`. `{"about": "...", "passes": true}` is another sound way of doing the task, such as a pivot where the
reference has a table, which the check must pass, and `prove --verify` verifies. `{"about": "...", "fails": [{"test":
"...", "says": "..."}]}` is wrong work that a loosened assertion must still reject: the check must fail, and only in
the tests whose names hold `test`, each with a message that holds `says`.
For a task with `defects/`, the check also lays each defect's files back over the app, alone, runs the app's own tests,
and passes only when one of them fails, so the agent left a test that catches the defect; the app's files are put back
after each. [tasks/README.md](tasks/README.md) lists the tasks, what each tests and what its check asserts.

## Obsolete React idioms

The apps run React 19 with the React Compiler, so some idioms an agent may know from older React are no longer needed.
`grade` counts them in what the agent left in the app: the lines that the diff against the trial's first commit adds
(not removed or context lines), in the app's own `.ts` and `.tsx` files under `src/`. It leaves out `src/api/` (the
generated client), `src/__eval__/` (the hidden check), `*.d.ts` and `*.gen.ts`. Each file is parsed as the agent
left it, with the oxc parser that Vite+ ships, so a comment or a string never counts. A finding counts when the line
it starts on is an added line. A name is React's only when it is imported from `"react"` (under any local name) or
is a member of React's default or namespace import, such as `React.memo`. A file that does not parse is listed in
`unparsed`, and its idioms are not counted.

| Key                  | What counts                                                                                                                                                    | What it can miss                                                                                                                         |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `forwardRef`         | Each call of React's `forwardRef`, or its import when the file never calls it                                                                                  | Calls through another variable, as `const wrap = forwardRef`, count once, as the import; one of a module that re-exports it is not seen  |
| `memo`               | As `forwardRef`. `memoized`, or a `memo` imported from elsewhere, is not React's                                                                               | The same                                                                                                                                 |
| `useMemo`            | Each call of React's `useMemo`, or its import when the file never calls it                                                                                     | The same                                                                                                                                 |
| `useCallback`        | As `useMemo`                                                                                                                                                   | The same                                                                                                                                 |
| `useContext`         | As `useMemo`                                                                                                                                                   | The same                                                                                                                                 |
| `providerElement`    | Each JSX element whose tag ends in `.Provider`. Syntax cannot tell a context from a library component, so `tags` lists them                                    | A context given to a variable and rendered under another name                                                                            |
| `defaultReactImport` | `import React from "react"`, `import React, { … } from "react"` and `import * as React from "react"`. `import type` is left out                                | Nothing in practice                                                                                                                      |
| `useEffectInPages`   | Each call of React's `useEffect` in a file under `src/pages/`                                                                                                  | An effect in a hook file outside `src/pages/` that a page calls, which counts as elsewhere                                               |
| `useEffectElsewhere` | Each call of React's `useEffect` in any other file under `src/`                                                                                                | The same                                                                                                                                 |
| `classComponent`     | A class whose `extends` names React's `Component` or `PureComponent`, imported or as `React.Component`                                                         | A class that extends a component class of the app's own                                                                                  |
| `indexKey`           | A JSX `key` that reads the second parameter of the function given to `.map`, `.flatMap` or `Array.from(items, …)`, as in `key={index}` or ``key={`row-${i}`}`` | An index from a `for` loop or `forEach`, or copied into another variable first. A local variable named as an outer index is taken for it |

`result.json` holds the counts under `idioms`. Each key above is `{ "count": N, "files": [...] }`, with the files'
paths from the app's folder, and `providerElement` adds `"tags"`. `total` adds up every count, the effects in pages
included, and `unparsed` lists the files not parsed. The report's outcomes table shows each trial's total without the
effects in pages, and those effects beside it, as `3 (+2 effects)`. Its "Obsolete React idioms" section shows each
idiom by model, as its count over the model's trials and the number of trials it was found in.

The counting has unit tests, which run in Node: `vp test` in this package.
