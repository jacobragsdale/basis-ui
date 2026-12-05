/* A report reads a result.json graded before idioms were counted, and one whose idioms do not read, as a trial
 * with no idioms, which it shows as a dash, rather than leaving the trial out; one graded before rounds repeated a
 * pair as its first repeat (scripts/results.ts); a budget the build left unweighed as not run; and a check graded
 * again with its first verdict beside it. */

import { describe, expect, test } from "vite-plus/test";

import { checkCell } from "./report-checks.ts";
import { idiomsCell } from "./report-idioms.ts";
import { verifyCell } from "./report.ts";
import { resultSchema } from "./results.ts";

const tokens = { cache_creation: 0, cache_read: 0, input: 0, output: 0 };

/** A result.json as grade wrote it before it counted idioms. */
const older = {
  agent: { limit_hit: null, wall_seconds: 60 },
  changes: { managed_files_changed: [], suppressions_added: [] },
  check: { failed: [], ok: true },
  commit: "abc1234",
  graded: "2026-12-05T00:00:00.000Z",
  model: "haiku",
  tag: "smoke",
  task: "trades-table",
  transcript: {
    commands: {},
    cost_usd: null,
    library_files_opened: [],
    skills_used: [],
    tokens,
    turns: 1,
  },
  trial: "/trials/one",
  verify: { failing_stages: [], ok: true },
  verify_log: { failing_runs_by_rule: {}, found: false },
};

const none = { count: 0, files: [] };
const counted = {
  classComponent: none,
  defaultReactImport: none,
  forwardRef: none,
  indexKey: none,
  memo: { count: 2, files: ["src/pages/trades.tsx"] },
  providerElement: { ...none, tags: [] },
  total: 4,
  unparsed: [],
  useCallback: { count: 1, files: ["src/pages/trades.tsx"] },
  useContext: none,
  useEffectElsewhere: none,
  useEffectInPages: { count: 1, files: ["src/pages/trades.tsx"] },
  useMemo: none,
};

describe("a result's idioms", () => {
  test("are none, a dash, in a result graded before they were counted", () => {
    const read = resultSchema.parse(older);
    expect(read.idioms).toBeUndefined();
    expect(idiomsCell(read)).toBe("-");
  });

  test("are none in a result whose idioms do not read, and the trial is still read", () => {
    const read = resultSchema.parse({ ...older, idioms: { total: "many" } });
    expect(read.idioms).toBeUndefined();
  });

  test("show their total with the pages' effects beside it", () => {
    const read = resultSchema.parse({ ...older, idioms: counted });
    expect(idiomsCell(read)).toBe("3 (+1 effects)");
  });
});

describe("a result's repeat", () => {
  test("is the first in a result graded before rounds repeated a pair", () => {
    expect(resultSchema.parse(older).repeat).toBe(1);
  });

  test("is the one grade read from the trial", () => {
    expect(resultSchema.parse({ ...older, repeat: 2 }).repeat).toBe(2);
  });
});

describe("a result's cells", () => {
  test("say a budget the build left unweighed is not run, in a result graded before grade told them apart", () => {
    const failed = { failing_stages: ["lint", "build", "budget"], ok: false };
    expect(verifyCell(resultSchema.parse({ ...older, verify: failed }))).toBe(
      "FAIL (lint, build; budget not run)",
    );
    const now = { failing_stages: ["build"], not_run_stages: ["budget"], ok: false };
    expect(verifyCell(resultSchema.parse({ ...older, verify: now }))).toBe(
      "FAIL (build; budget not run)",
    );
    const over = { failing_stages: ["budget"], ok: false };
    expect(verifyCell(resultSchema.parse({ ...older, verify: over }))).toBe("FAIL (budget)");
  });

  test("show a check graded again with the first verdict beside the new one where they differ", () => {
    const first = { failed: [{ name: "importing trades" }], ok: false };
    const again = resultSchema.parse({ ...older, check_first: first });
    expect(checkCell(again)).toBe("pass (first FAIL (1))");
    expect(checkCell(resultSchema.parse({ ...older, check_first: older.check }))).toBe("pass");
    expect(checkCell(resultSchema.parse(older))).toBe("pass");
  });
});
