/* What the tool results of a transcript showed the agent: each ERROR line of a command that checks the app, and each
 * failing `vp run verify` with the rules it failed. */

interface ErrorShown {
  readonly line: string;
  readonly times: number;
}

interface VerifyRunsShown {
  /** The failing verify runs the agent was shown. */
  readonly failing_verify_runs: number;
  /** For each rule, the failing runs that failed it: the verify log's numbers, as the transcript has them. */
  readonly failing_runs_by_rule: Readonly<Record<string, number>>;
}

/** A tool's result, and the shell command that printed it: null for a tool that is not the shell, such as a read. */
interface ToolOutput {
  readonly command: string | null;
  readonly text: string;
}

function tally(values: readonly string[]): Readonly<Record<string, number>> {
  const counts = new Map<string, number>();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return Object.fromEntries(counts);
}

function distinct(values: readonly string[]): readonly string[] {
  return [...new Set(values)];
}

/** A command that checks the app: `vp run verify`, `vp test`, `vp check`, a build or `vp run shot`, whose ERROR lines
 * are failures. `vp run docs` is not one: it prints the README's examples of ERROR lines. */
const checking = /\bvp\s+(?:run\s+)?(?:verify|test|check|build|shot)\b/u;

/** The lines of the outputs of commands that check the app, each trimmed, one list an output. */
function checkedLines(outputs: readonly ToolOutput[]): readonly (readonly string[])[] {
  return outputs
    .filter((output) => output.command !== null && checking.test(output.command))
    .map((output) => output.text.split("\n").map((line) => line.trim()));
}

/** Every distinct line starting with ERROR that a command checking the app showed the agent, with how many times. */
function errorsShown(outputs: readonly ToolOutput[]): readonly ErrorShown[] {
  const maxLength = 400;
  const shown = checkedLines(outputs).flatMap((lines) =>
    lines.filter((line) => line.startsWith("ERROR")).map((line) => line.slice(0, maxLength)),
  );
  return Object.entries(tally(shown))
    .map(([line, times]) => ({ line, times }))
    .toSorted((one, other) => other.times - one.times);
}

/** The line `vp run verify` ends a failing run with. */
const verifyFailed = "ERROR vp run verify failed";

/** The line verify prints for the budget stage when the build failed: the budget did not run, so it failed no rule. */
const budgetNotRun = "ERROR the budget was not weighed, since the build failed";

/** The rule an ERROR line of verify's names: a lint rule as `plugin(rule)`, a TypeScript error as `TSnnnn`, or else
 * what kind of failure it is. */
function ruleOf(line: string): string {
  const named = /\((?<rule>[\w-]+\([\w/-]+\))\)/u.exec(line) ?? /\((?<rule>TS\d+)\)/u.exec(line);
  const rule = named?.groups?.["rule"];
  if (rule !== undefined) {
    return rule;
  }
  if (line.includes("is not formatted")) {
    return "format";
  }
  return line.includes(" the test ") ? "a test failed" : "other";
}

/** Each failing verify run a tool result showed, and the rules each failed, each counted once a run. A budget the
 * build left unweighed is not a rule the run failed. */
function verifyRunsShown(outputs: readonly ToolOutput[]): VerifyRunsShown {
  const failing = checkedLines(outputs).filter((lines) =>
    lines.some((line) => line.startsWith(verifyFailed)),
  );
  const rules = failing.flatMap((lines) => {
    const errors = lines.filter(
      (line) =>
        line.startsWith("ERROR") &&
        !line.startsWith(verifyFailed) &&
        !line.startsWith(budgetNotRun),
    );
    return distinct(errors.map((line) => ruleOf(line)));
  });
  const counted = Object.entries(tally(rules)).toSorted(([, one], [, other]) => other - one);
  return { failing_runs_by_rule: Object.fromEntries(counted), failing_verify_runs: failing.length };
}

export { distinct, errorsShown, tally, verifyRunsShown };
export type { ErrorShown, ToolOutput, VerifyRunsShown };
