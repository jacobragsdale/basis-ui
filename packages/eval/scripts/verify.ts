/* The app's `vp run verify --json`, read as the grade records it: whether it passed, each failing stage, and each
 * ERROR it reported with its rule and file. */

import { z } from "zod";

import { attempt } from "./common.ts";

const millisecondsInSecond = 1000;

const verifyError = z.object({
  file: z.string().nullable().default(null),
  line: z.number().nullable().default(null),
  message: z.string().default(""),
  rule: z.string().nullable().default(null),
});
const verifyStage = z.object({
  errors: z.array(verifyError).default([]),
  name: z.string(),
  ok: z.boolean(),
});
const verifyReport = z.object({ ok: z.boolean(), stages: z.array(verifyStage) });

interface VerifyResult {
  readonly ok: boolean;
  readonly ran: boolean;
  /** The stages that ran and failed. */
  readonly failing_stages: readonly string[];
  /** The stages that could not run, since a stage they need failed: the budget, when the build failed. */
  readonly not_run_stages?: readonly string[];
  readonly failures: readonly {
    readonly stage: string;
    readonly rule: string | null;
    readonly file: string | null;
    readonly line: number | null;
    readonly message: string;
  }[];
  readonly seconds: number;
  /** When the first run failed its tests stage and verify ran again: the stages that first run failed. */
  readonly first_failing_stages?: readonly string[];
}

/** The stage each stage needs to have passed before it can run: the budget weighs the build's output. */
const needs: Readonly<Record<string, string>> = { budget: "build" };

/** The stages of a run that failed, and those that did not run, since a stage they need failed, which verify reports
 * as failed too: the budget, when the build failed, says only that it was not weighed. */
function stagesOf(stages: readonly { readonly name: string; readonly ok: boolean }[]): {
  readonly failing: readonly string[];
  readonly notRun: readonly string[];
} {
  const failed = stages.filter((stage) => !stage.ok).map((stage) => stage.name);
  const unrun = (name: string): boolean => {
    const needed = needs[name];
    return needed !== undefined && failed.includes(needed);
  };
  return {
    failing: failed.filter((name) => !unrun(name)),
    notRun: failed.filter((name) => unrun(name)),
  };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** `vp run verify --json` in the app, as one report. */
function verifyApp(app: string, env: NodeJS.ProcessEnv, gate: readonly string[]): VerifyResult {
  const started = performance.now();
  const ran = attempt([...gate, "vp", "run", "verify", "--json"], { cwd: app, env, quiet: true });
  const seconds = Math.round((performance.now() - started) / millisecondsInSecond);
  const line = ran.stdout.split("\n").find((text) => text.startsWith("{"));
  const parsed = line === undefined ? undefined : verifyReport.safeParse(parseJson(line)).data;
  if (parsed === undefined) {
    const last = ran.stderr.trim().split("\n").at(-1) ?? "";
    return {
      failing_stages: ["verify"],
      failures: [
        {
          file: null,
          line: null,
          message: `verify printed no report: ${last}`,
          rule: null,
          stage: "verify",
        },
      ],
      ok: false,
      ran: false,
      seconds,
    };
  }
  const { failing, notRun } = stagesOf(parsed.stages);
  return {
    failing_stages: failing,
    failures: parsed.stages
      .filter((stage) => failing.includes(stage.name))
      .flatMap((stage) => stage.errors.map((error) => ({ ...error, stage: stage.name }))),
    not_run_stages: notRun,
    ok: parsed.ok,
    ran: true,
    seconds,
  };
}

/** Verify, run again when its tests stage failed: a test run that meets a dependency Vite has not yet optimized, such
 * as the first after a new import, can reload the page under the tests and fail on its own. The second run's verdict
 * is the grade's, and the first's failing stages are kept beside it. */
function verifyTwice(app: string, env: NodeJS.ProcessEnv, gate: readonly string[]): VerifyResult {
  const first = verifyApp(app, env, gate);
  if (first.ok || !first.failing_stages.includes("tests")) {
    return first;
  }
  return { ...verifyApp(app, env, gate), first_failing_stages: first.failing_stages };
}

export { stagesOf, verifyTwice };
export type { VerifyResult };
