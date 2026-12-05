/* A trial's check graded again (scripts/recheck.ts) keeps the first grading's check beside the new one, through any
 * later recheck, with the commit of the checks that graded it, and leaves the rest of the result as it was. */

import { describe, expect, test } from "vite-plus/test";

import { rechecked } from "./recheck.ts";
import { readTranscript } from "./transcript.ts";

const first = { failed: [{ message: "No file input", name: "importing trades" }], ok: false };
const now = { failed: [], ok: true, passed: ["importing trades"] };
/** The metrics of a transcript that is not there: zeros, as grade reads a trial cut short before its first line. */
const transcript = readTranscript("/nonexistent/transcript.jsonl");
const before = { agent: { wall_seconds: 60 }, check: first, tag: "round2", verify: { ok: true } };

describe("a check graded again", () => {
  test("keeps the first grading's check under check_first, with the new one and its commit", () => {
    const again = rechecked(before, {
      at: "2026-12-05T20:00:00.000Z",
      check: now,
      commit: "abc1234",
      transcript,
      verifyLog: undefined,
    });
    expect(again).toMatchObject({
      agent: before.agent,
      check: now,
      check_commit: "abc1234",
      check_first: first,
      rechecked: "2026-12-05T20:00:00.000Z",
      transcript,
      verify: before.verify,
    });
    expect(again).not.toHaveProperty("verify_log");
  });

  test("keeps the first grading's check through a second recheck", () => {
    const once = rechecked(before, {
      at: "2026-12-05T20:00:00.000Z",
      check: now,
      commit: "abc1234",
      transcript,
      verifyLog: undefined,
    });
    const twice = rechecked(
      { ...once, check: once["check"], tag: "round2" },
      {
        at: "2026-12-05T21:00:00.000Z",
        check: { failed: [], ok: true, passed: [] },
        commit: "def5678",
        transcript,
        verifyLog: undefined,
      },
    );
    expect(twice).toMatchObject({ check_commit: "def5678", check_first: first });
  });
});
