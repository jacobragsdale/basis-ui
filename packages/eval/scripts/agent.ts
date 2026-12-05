/* The agent's process: `claude` in a transient systemd scope of the user's, its memory capped and its swap refused, run
 * until it ends or the wall clock runs out, when the scope, and every process in it, is stopped. Whatever the agent
 * leaves running, such as a `vp dev`, is killed with the scope after it ends. */

import { spawn } from "node:child_process";
import { once } from "node:events";
import { closeSync, openSync } from "node:fs";
import path from "node:path";

import { z } from "zod";

import { attempt } from "./common.ts";

const millisecondsInSecond = 1000;
const secondsInMinute = 60;
/** How long a stopped agent has to end before its scope is killed. */
const graceSeconds = 15;

/** Stops every process in the scope: the agent, and whatever it left running, such as a `vp dev`. */
function stopScope(unit: string, signal: "SIGTERM" | "SIGKILL"): void {
  attempt(["systemctl", "--user", "kill", `--signal=${signal}`, `${unit}.scope`], {
    cwd: "/",
    quiet: true,
  });
}

interface AgentJob {
  readonly unit: string;
  readonly app: string;
  readonly args: readonly string[];
  readonly env: NodeJS.ProcessEnv;
  readonly transcript: string;
  readonly memory: string;
  readonly minutes: number;
}

interface AgentEnd {
  readonly code: number | null;
  readonly signal: string | null;
  readonly timedOut: boolean;
}

/** The agent's own process namespace, from bubblewrap: it sees the host's files as they are and no process but its
 * own, so a `pkill -f "vp dev"` of its, which trial agents do run, stops nothing else on the host. */
const ownProcesses = [
  "bwrap",
  "--dev-bind",
  "/",
  "/",
  "--unshare-pid",
  "--proc",
  "/proc",
  "--die-with-parent",
  "--",
] as const;

/** `systemd-run`'s arguments: a transient scope of the user's, its memory capped and its swap refused, running the
 * agent among its own processes. */
function scopeArgs(job: AgentJob): readonly string[] {
  return [
    "--user",
    "--scope",
    "--quiet",
    "--unit",
    job.unit,
    "-p",
    `MemoryMax=${job.memory}`,
    "-p",
    "MemorySwapMax=0",
    "--",
    ...ownProcesses,
    "claude",
    ...job.args,
  ];
}

/** Stops the scope once the clock runs out: SIGTERM, then SIGKILL after a grace. Says whether it did. */
function startClock(job: AgentJob): { readonly stop: () => void; readonly fired: () => boolean } {
  let fired = false;
  const timer = setTimeout(
    () => {
      fired = true;
      stopScope(job.unit, "SIGTERM");
      setTimeout(() => {
        stopScope(job.unit, "SIGKILL");
      }, graceSeconds * millisecondsInSecond).unref();
    },
    job.minutes * secondsInMinute * millisecondsInSecond,
  );
  return {
    fired: () => fired,
    stop: () => {
      clearTimeout(timer);
    },
  };
}

/** Runs the agent in its scope until it ends or the clock runs out, its stdout into `transcript`. Whatever it leaves
 * running in the scope is killed after. */
async function runAgent(job: AgentJob): Promise<AgentEnd> {
  const out = openSync(job.transcript, "w");
  const errors = openSync(path.join(path.dirname(job.transcript), "agent.stderr.log"), "w");
  const child = spawn("systemd-run", scopeArgs(job), {
    cwd: job.app,
    env: job.env,
    stdio: ["ignore", out, errors],
  });
  const clock = startClock(job);
  const [code, signal] = z
    .tuple([z.number().nullable(), z.string().nullable()])
    .parse(await once(child, "close"));
  clock.stop();
  stopScope(job.unit, "SIGKILL");
  closeSync(out);
  closeSync(errors);
  return { code, signal, timedOut: clock.fired() };
}

export { runAgent };
export type { AgentEnd, AgentJob };
