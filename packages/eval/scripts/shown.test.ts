/* What a transcript showed the agent (scripts/shown.ts): ERROR lines count only from the commands that check the app,
 * not from `vp run docs`, whose README examples print ERROR lines; and a budget the build left unweighed fails no
 * rule. */

import { describe, expect, test } from "vite-plus/test";

import { errorsShown, verifyRunsShown } from "./shown.ts";

const docs = {
  command: "vp run docs ui/testing-the-app",
  text: "A request no handler takes fails:\n\n    ERROR mockApi has no handler for GET /api/positions?desk=US\n",
};

const verify = {
  command: "vp run verify 2>&1 | tail -40",
  text: [
    "ERROR src/pages/trades.tsx:12: a statement too many (eslint(max-statements)): split the function.",
    "ERROR the budget was not weighed, since the build failed: fix the build stage's ERROR lines, then run vp run verify --stage build --stage budget.",
    "ERROR vp run verify failed 2 of 10 stages, lint and budget: fix each ERROR line above.",
  ].join("\n"),
};

describe("the ERROR lines shown", () => {
  test("are those of the commands that check the app, not the docs' examples", () => {
    const shown = errorsShown([docs, verify]).map((each) => each.line);
    expect(shown).toHaveLength(3);
    expect(shown.some((line) => line.includes("mockApi has no handler"))).toBe(false);
  });

  test("count a test run's, a check's, a build's and a shot's, and nothing a read shows", () => {
    const outputs = [
      "vp test run src/pages",
      "vp check",
      "vp run build",
      "vp run shot /trades",
    ].map((command) => ({ command, text: "ERROR one" }));
    expect(errorsShown([...outputs, { command: null, text: "ERROR in a file read" }])).toEqual([
      { line: "ERROR one", times: 4 },
    ]);
  });
});

describe("the failing verify runs shown", () => {
  test("count the rules each failed, but not a budget the build left unweighed", () => {
    expect(verifyRunsShown([docs, verify])).toEqual({
      failing_runs_by_rule: { "eslint(max-statements)": 1 },
      failing_verify_runs: 1,
    });
  });
});
