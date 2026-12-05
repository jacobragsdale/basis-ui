/* The report's cells and section for a trial's hidden check: its verdict, the first grading's beside it when grade's
 * --recheck graded it again with another, and the list of those graded again (report.ts). */

import path from "node:path";

import { table } from "./markdown.ts";
import type { Result } from "./results.ts";

/** A result's model, numbered by its repeat when the results hold a repeat. */
function modelCell(result: Result, all: readonly Result[]): string {
  return all.some((each) => each.repeat > 1)
    ? `${result.model} #${String(result.repeat)}`
    : result.model;
}

function verdict(check: Result["check"]): string {
  return check.ok ? "pass" : `FAIL (${String(check.failed.length)})`;
}

/** The check's verdict; for a check graded again whose verdict changed, the first one beside it. */
function checkCell(result: Result): string {
  const first = result.check_first;
  return first === undefined || first.ok === result.check.ok
    ? verdict(result.check)
    : `${verdict(result.check)} (first ${verdict(first)})`;
}

/** Each trial whose check was graded again with another verdict, and each still failing, with the tests it fails. */
function rechecked(all: readonly Result[]): string {
  const again = all.filter((result) => result.check_first !== undefined);
  if (again.length === 0) {
    return "No trial's check was graded again.";
  }
  const commits = [...new Set(again.map((result) => result.check_commit ?? "?"))].join(", ");
  const shown = again.filter(
    (result) => result.check_first?.ok !== result.check.ok || !result.check.ok,
  );
  const lines = [
    `${String(again.length)} trials' checks were graded again with the checks of ${commits}; ${String(again.filter((result) => result.check_first?.ok !== result.check.ok).length)} changed verdict.`,
    "",
  ];
  return [
    ...lines,
    shown.length === 0
      ? "Every check graded again passes, as it did first."
      : table(
          ["Task", "Model", "First", "Now", "Failing now", "Trial"],
          shown.map((result) => [
            result.task,
            modelCell(result, all),
            result.check_first === undefined ? "" : verdict(result.check_first),
            verdict(result.check),
            result.check.failed.map((failed) => failed.name).join("; "),
            path.basename(result.trial),
          ]),
        ),
  ].join("\n");
}

export { checkCell, modelCell, rechecked };
