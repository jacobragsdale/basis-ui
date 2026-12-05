/* What the tool results of a transcript showed the agent: each ERROR line, and each failing `vp run verify` with the
 * rules it failed. */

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

/** Every distinct line starting with ERROR that a tool result showed the agent, with how many times. */
function errorsShown(results: readonly string[]): readonly ErrorShown[] {
  const maxLength = 400;
  const shown = results.flatMap((result) =>
    result
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.startsWith("ERROR"))
      .map((line) => line.slice(0, maxLength)),
  );
  return Object.entries(tally(shown))
    .map(([line, times]) => ({ line, times }))
    .toSorted((one, other) => other.times - one.times);
}

/** The line `vp run verify` ends a failing run with. */
const verifyFailed = "ERROR vp run verify failed";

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

/** Each failing verify run a tool result showed, and the rules each failed, each counted once a run. */
function verifyRunsShown(results: readonly string[]): VerifyRunsShown {
  const shown = results.map((result) => result.split("\n").map((line) => line.trim()));
  const failing = shown.filter((output) => output.some((line) => line.startsWith(verifyFailed)));
  const rules = failing.flatMap((output) => {
    const errors = output.filter(
      (line) => line.startsWith("ERROR") && !line.startsWith(verifyFailed),
    );
    return distinct(errors.map((line) => ruleOf(line)));
  });
  const counted = Object.entries(tally(rules)).toSorted(([, one], [, other]) => other - one);
  return { failing_runs_by_rule: Object.fromEntries(counted), failing_verify_runs: failing.length };
}

export { distinct, errorsShown, tally, verifyRunsShown };
export type { ErrorShown, VerifyRunsShown };
