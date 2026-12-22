/* What an attempt to open a view tells the hook: each change, and nothing for a frame the grid took. React keeps every
 * update it is given until the component renders, so a scroll that reported its frames held them all. */

import { expect, test, vi } from "vite-plus/test";

import type { ViewListener } from "#engine/view-types.ts";
import { ViewAttempt } from "#react/attempt.ts";
import type { Opened, Sinks } from "#react/attempt.ts";

import { emptyFrame, recorded } from "./channel.ts";

const opening = { chartWindow: null, layoutJson: "{}", viewport: null, whole: false };

/** An attempt opened with `sinks`, what it told the hook, and the listener it gave the engine. */
async function attempted(
  sinks: Sinks,
): Promise<{ readonly told: (Opened | null)[]; readonly listener: ViewListener | undefined }> {
  const { connection } = recorded();
  const opened = vi.spyOn(connection, "open");
  const told: (Opened | null)[] = [];
  const attempt = new ViewAttempt(
    "0:positions",
    (update) => {
      told.push(update(told.at(-1) ?? null));
    },
    sinks,
  );
  await attempt.open({ connectionFor: async () => connection }, "positions", { current: opening });
  return { listener: opened.mock.calls[0]?.[2], told };
}

test("tells the hook once that the view is open, and nothing for the frames a grid takes", async () => {
  const { listener, told } = await attempted({ chart: () => false, frame: () => true });
  for (let frame = 0; frame < 3; frame += 1) {
    listener?.frame?.(emptyFrame());
  }
  expect(told.map((each) => each?.state.status)).toStrictEqual(["opening", "open"]);
  expect(told.at(-1)?.state.frame).toBeNull();
});

test("tells the hook each frame that nothing takes", async () => {
  const { listener, told } = await attempted({ chart: () => false, frame: () => false });
  const frames = [emptyFrame(), emptyFrame()];
  for (const frame of frames) {
    listener?.frame?.(frame);
  }
  expect(told.map((each) => each?.state.frame)).toStrictEqual([null, ...frames]);
});

test("tells the hook why a refused change was refused, and once a later one is taken, that it stands", async () => {
  const { listener, told } = await attempted({ chart: () => false, frame: () => true });
  listener?.frame?.(emptyFrame());
  listener?.error?.("no such column");
  listener?.frame?.(emptyFrame());
  listener?.frame?.({ ...emptyFrame(), changedAtMs: 1 });
  expect(told.map((each) => each?.state.error)).toStrictEqual([null, null, "no such column", null]);
});
