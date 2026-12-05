/* The task that stops the app's `vp dev`:
 *
 *   vp run dev-stop
 *
 * It stops exactly the process `vp dev` recorded (dev-record.ts), once that answers at its port as this app's `vp dev`,
 * and removes the record; with nothing running, it fails with an ERROR line. So an agent that started `vp dev` in the
 * background, to drive the app with Playwright, stops it without matching processes by name, which on a shared machine
 * stops other people's servers and matches the agent's own shell. */

import { setTimeout as sleep } from "node:timers/promises";

import { readRecord, recordPath, removeRecord } from "./dev-record.ts";
import type { DevRecord } from "./dev-record.ts";
import { answering } from "./dev-server.ts";
import { readArgs } from "./task-args.ts";
import { TaskError } from "./task-error.ts";

/** Whether the process `pid` is running. */
function running(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: it runs, as another user's.
    return error instanceof Error && "code" in error && error.code === "EPERM";
  }
}

/** How long a `vp dev` may take to end once asked, and how often it is looked at. */
const endMs = 10_000;
const pollMs = 100;

/** Waits for `pid` to end, at most `limitMs`; whether it did. */
async function ended(pid: number, limitMs: number): Promise<boolean> {
  if (!running(pid)) {
    return true;
  }
  if (limitMs <= 0) {
    return false;
  }
  await sleep(pollMs);
  return ended(pid, limitMs - pollMs);
}

/** Where a recorded `vp dev` answers. */
function originOf({ port }: DevRecord): string {
  return `http://localhost:${String(port)}`;
}

const startAgain =
  "start one with vp dev only to drive the app with Playwright, since vp run shot starts and stops its own";

/** The record in the app at `root`, or the failure that says there is none. */
function recordOf(root: string): DevRecord {
  const record = readRecord(root);
  if (record === undefined) {
    throw new TaskError(
      `ERROR no vp dev of this app is running, since none is recorded in ${recordPath}, so nothing was stopped: ${startAgain}.`,
    );
  }
  return record;
}

/** The record of a `vp dev` of this app that is running and answers at its port, or the failure that says why there
 * is none to stop; a record that is no longer true is removed. */
async function runningRecord(root: string): Promise<DevRecord> {
  const record = recordOf(root);
  const origin = originOf(record);
  if (!running(record.pid)) {
    removeRecord(root);
    throw new TaskError(
      `ERROR no vp dev of this app is running: the one recorded, process ${String(record.pid)} at ${origin}, has ended, and its record is removed: ${startAgain}.`,
    );
  }
  const found = await answering(origin, root);
  if (found.kind !== "this") {
    removeRecord(root);
    throw new TaskError(
      `ERROR process ${String(record.pid)}, which ${recordPath} records, does not answer at ${origin} as this app's vp dev, so it may be another program and was not stopped; its record is removed: stop that vp dev with Ctrl+C in the terminal that started it.`,
    );
  }
  return record;
}

/** Ends `pid`: asked first, then forced if it has not ended within `endMs`. */
async function stopProcess(pid: number): Promise<void> {
  process.kill(pid, "SIGTERM");
  if (!(await ended(pid, endMs))) {
    process.kill(pid, "SIGKILL");
    await ended(pid, endMs);
  }
}

/** `vp run dev-stop`: stops the app's recorded `vp dev`, as this file's header says. */
async function devStop(root: string, args: readonly string[]): Promise<string> {
  readArgs(args, {
    flags: {},
    most: 0,
    task: "vp run dev-stop",
    usage: "run vp run dev-stop, which stops the vp dev this app recorded",
  });
  const record = await runningRecord(root);
  await stopProcess(record.pid);
  removeRecord(root);
  return `Stopped vp dev, process ${String(record.pid)}, which served ${originOf(record)}/.`;
}

export { devStop };
