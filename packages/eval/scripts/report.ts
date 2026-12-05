/* Writes a round's report, in Markdown, from the result.json of each graded trial:
 *
 *   node scripts/report.ts [--tag TAG] [--commit COMMIT] [--out FILE]
 *
 * A table of each task by model: whether verify and the hidden check passed, the turns, the verify runs, the tokens,
 * the cost, the minutes and the obsolete React idioms the agent wrote; each idiom's count by model (report-idioms.ts);
 * what each agent did besides (skills, docs, the library's files, suppressions, framework files, limits); the rules
 * and ERROR lines that cost the most failing runs, by model; and each model's totals. A trial whose check was graded
 * again (grade's --recheck) shows its first verdict beside its new one where they differ, and the report lists each
 * of those. Without --tag it reports the trials that have none. Where a pair was tried more than once, the latest
 * counts; a round's repeats of a pair are rows of their own, each model numbered by its repeat. */

import { writeFileSync } from "node:fs";

import { models, option, runMain } from "./common.ts";
import { table } from "./markdown.ts";
import { checkCell, modelCell, rechecked } from "./report-checks.ts";
import { idiomsCell, idiomsSection } from "./report-idioms.ts";
import { results, thousand } from "./results.ts";
import type { Result } from "./results.ts";
import { stagesOf } from "./verify.ts";

const secondsInMinute = 60;
const shownRules = 10;
const shownErrors = 8;
const million = 1_000_000;

function tokens(count: number): string {
  if (count >= million) {
    return `${(count / million).toFixed(1)}M`;
  }
  return count >= thousand ? `${String(Math.round(count / thousand))}k` : String(count);
}

function money(cost: number | null): string {
  return cost === null ? "?" : `$${cost.toFixed(2)}`;
}

function minutes(seconds: number | null): string {
  return seconds === null ? "?" : (seconds / secondsInMinute).toFixed(1);
}

/** The skills the agent called, or else the SKILL.md files it read. */
function skillsCell(result: Result): string {
  const { skill_files_read: skillFiles, skills_used: skills } = result.transcript;
  if (skills.length > 0) {
    return skills.join(", ");
  }
  return skillFiles > 0 ? `read ${String(skillFiles)} SKILL.md` : "none";
}

/** Verify's verdict, and the stages that failed. A stage that could not run, as the budget when the build failed, is
 * said as not run, also in a result graded before grade told the two apart. */
function verifyCell(result: Result): string {
  if (result.verify.ok) {
    return "pass";
  }
  const { failing, notRun } = stagesOf(
    [...result.verify.failing_stages, ...(result.verify.not_run_stages ?? [])].map((name) => ({
      name,
      ok: false,
    })),
  );
  const unrun = notRun.length === 0 ? "" : `; ${notRun.join(", ")} not run`;
  return `FAIL (${failing.join(", ")}${unrun})`;
}

function outcomes(all: readonly Result[]): string {
  return table(
    [
      "Task",
      "Model",
      "Verify",
      "Check",
      "Turns",
      "Verify runs",
      "Tokens in / out / cache",
      "Cost",
      "Minutes",
      "Obsolete React",
    ],
    all.map((result) => {
      const { tokens: used } = result.transcript;
      return [
        result.task,
        modelCell(result, all),
        verifyCell(result),
        checkCell(result),
        String(result.transcript.turns),
        String(result.transcript.commands["vp run verify"] ?? 0),
        `${tokens(used.input)} / ${tokens(used.output)} / ${tokens(used.cache_read + used.cache_creation)}`,
        money(result.transcript.cost_usd),
        minutes(result.agent.wall_seconds),
        idiomsCell(result),
      ];
    }),
  );
}

function behaviour(all: readonly Result[]): string {
  return table(
    [
      "Task",
      "Model",
      "Skills",
      "vp run docs",
      "vp check / vp test",
      "Library files opened",
      "Suppressions",
      "Framework files edited",
      "Limit",
    ],
    all.map((result) => {
      const { commands, library_files_opened: opened } = result.transcript;
      return [
        result.task,
        modelCell(result, all),
        skillsCell(result),
        String(commands["vp run docs"] ?? 0),
        `${String(commands["vp check"] ?? 0)} / ${String(commands["vp test"] ?? 0)}`,
        String(opened.length),
        String(result.changes.suppressions_added.length),
        result.changes.managed_files_changed.join(", ") || "none",
        result.agent.limit_hit ?? "",
      ];
    }),
  );
}

/** Each rule's failing verify runs over a model's trials: from the verify log where the app wrote one, otherwise from
 * the failing runs the transcript shows. */
function rulesOf(trials: readonly Result[]): readonly (readonly [string, number])[] {
  const counts = new Map<string, number>();
  for (const result of trials) {
    const byRule = result.verify_log.found
      ? result.verify_log.failing_runs_by_rule
      : result.transcript.failing_runs_by_rule;
    for (const [rule, runs] of Object.entries(byRule)) {
      counts.set(rule, (counts.get(rule) ?? 0) + runs);
    }
  }
  return [...counts.entries()].toSorted(([, one], [, other]) => other - one).slice(0, shownRules);
}

function errorsOf(trials: readonly Result[]): readonly (readonly [string, number])[] {
  const counts = new Map<string, number>();
  for (const result of trials) {
    for (const { line, times } of result.transcript.errors_shown) {
      counts.set(line, (counts.get(line) ?? 0) + times);
    }
  }
  return [...counts.entries()].toSorted(([, one], [, other]) => other - one).slice(0, shownErrors);
}

function costs(all: readonly Result[]): string {
  return Object.keys(models)
    .flatMap((model) => {
      const trials = all.filter((result) => result.model === model);
      if (trials.length === 0) {
        return [];
      }
      const rules = rulesOf(trials);
      const errors = errorsOf(trials);
      const fromLog = trials.every((result) => result.verify_log.found)
        ? "Failing verify runs, from the verify log"
        : "Failing verify runs, from the log or the transcript";
      return [
        `### ${model}`,
        "",
        rules.length === 0
          ? "No rule failed."
          : table(
              ["Rule", fromLog],
              rules.map(([rule, runs]) => [`\`${rule}\``, String(runs)]),
            ),
        "",
        errors.length === 0
          ? "No ERROR line was shown."
          : table(
              ["ERROR line shown", "Times"],
              errors.map(([line, times]) => [line, String(times)]),
            ),
        "",
      ];
    })
    .join("\n");
}

function totals(all: readonly Result[]): string {
  const again = all.some((result) => result.check_first !== undefined);
  return table(
    [
      "Model",
      "Trials",
      "Verify passed",
      ...(again ? ["Check passed first"] : []),
      "Check passed",
      "Both",
      "Turns",
      "Tokens out",
      "Cost",
      "Minutes",
    ],
    Object.keys(models).flatMap((model) => {
      const trials = all.filter((result) => result.model === model);
      if (trials.length === 0) {
        return [];
      }
      const sum = (read: (result: Result) => number | null): number =>
        trials.reduce((total, result) => total + (read(result) ?? 0), 0);
      return [
        [
          model,
          String(trials.length),
          String(trials.filter((result) => result.verify.ok).length),
          ...(again
            ? [String(trials.filter((result) => (result.check_first ?? result.check).ok).length)]
            : []),
          String(trials.filter((result) => result.check.ok).length),
          String(trials.filter((result) => result.verify.ok && result.check.ok).length),
          String(sum((result) => result.transcript.turns)),
          tokens(sum((result) => result.transcript.tokens.output)),
          money(sum((result) => result.transcript.cost_usd)),
          minutes(sum((result) => result.agent.wall_seconds)),
        ],
      ];
    }),
  );
}

function report(tag: string | undefined, commit: string | undefined): string {
  const all = results(tag, commit);
  const commits = [...new Set(all.map((result) => result.commit))].join(", ");
  return [
    `# Agent trials${tag === undefined ? "" : `: ${tag}`}`,
    "",
    all.length === 0
      ? "No graded trial has this tag."
      : `${String(all.length)} trials on basis-ui ${commits}, graded by ${all.at(-1)?.graded.slice(0, "YYYY-MM-DD".length) ?? ""}.`,
    "",
    "## Outcomes",
    "",
    outcomes(all),
    "",
    "## Checks graded again",
    "",
    rechecked(all),
    "",
    "## Obsolete React idioms",
    "",
    idiomsSection(all),
    "",
    "## What each agent did",
    "",
    behaviour(all),
    "",
    "## What cost the most runs, by model",
    "",
    costs(all),
    "## Totals by model",
    "",
    totals(all),
    "",
  ].join("\n");
}

function main(): void {
  const args = process.argv.slice(2);
  const text = report(option(args, "tag"), option(args, "commit"));
  const out = option(args, "out");
  if (out !== undefined) {
    writeFileSync(out, text);
  }
  process.stdout.write(text);
}

if (import.meta.main) {
  await runMain(main);
}

export { verifyCell };
