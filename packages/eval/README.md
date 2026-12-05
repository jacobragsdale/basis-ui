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
node scripts/prove.ts --verify          # each check fails on the base app and passes on its reference
node scripts/round.ts --models haiku,sonnet,opus --tasks all --tag TAG
node scripts/report.ts --tag TAG --out report.md
```

Each command also runs as `vp run @basis/eval#NAME -- ARGS`. A round is safe to run again. It skips a pair that has a
`result.json` for the same tag and commit, and it grades a trial whose agent ended but was never graded.

`BASIS_EVAL_GATE` names a command that grade's and prove's `vp run verify` and `vp test` run under, such as a host's
memory gate. `CARGO_BUILD_JOBS` (1 by default) and `CARGO_TARGET_DIR` reach parallax's Rust build.

## Commands

| Command  | Arguments                                                                                                               |
| -------- | ----------------------------------------------------------------------------------------------------------------------- |
| `base`   | `[--force]`                                                                                                             |
| `trial`  | `--task ID --model haiku\|sonnet\|opus [--tag TAG] [--turns 150] [--minutes 30] [--memory 8G] [--commit C]`             |
| `grade`  | `TRIAL_DIR`                                                                                                             |
| `round`  | `[--models LIST] [--tasks all\|LIST] [--tag TAG] [--concurrency 1] [--turns N] [--minutes N] [--memory M] [--commit C]` |
| `report` | `[--tag TAG] [--commit C] [--out FILE]`                                                                                 |
| `prove`  | `[--task ID]... [--verify] [--commit C]`                                                                                |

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

A check tests what a user sees, through roles and visible text, so it passes whatever way an agent builds the page.
