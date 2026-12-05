/* `vp dev`'s record of itself: once it listens, the preset's plugin writes its process id, port and app's root to
 * `node_modules/.cache/basis-ui/dev-server.json`, and removes the file as the server ends, so `vp run dev-stop`
 * (dev-stop.ts) stops exactly that process. The process recorded is Vite's own, which `vp` starts: when it ends, `vp`
 * ends. */

import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:net";
import path from "node:path";

import { z } from "zod";

/** Where the record is, from the app's root: in the cache folder under `node_modules`, which git ignores. */
const recordPath = "node_modules/.cache/basis-ui/dev-server.json";

const recordSchema = z.object({
  pid: z.int().positive(),
  port: z.int().positive(),
  root: z.string(),
});

/** What a running `vp dev` records of itself. */
type DevRecord = z.infer<typeof recordSchema>;

function recordFile(root: string): string {
  return path.join(root, recordPath);
}

/** The record in the app at `root`, or `undefined` when there is none or it cannot be read. */
function readRecord(root: string): DevRecord | undefined {
  try {
    const text = readFileSync(recordFile(root), "utf8");
    const parsed = recordSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

/** Removes the record, if it is the one of `pid`, or whatever it is when `pid` is not given. */
function removeRecord(root: string, pid?: number): void {
  if (pid !== undefined && readRecord(root)?.pid !== pid) {
    return;
  }
  rmSync(recordFile(root), { force: true });
}

/** Writes the record of this process as the app's `vp dev` at `port`; whether it could. */
function writeRecord(root: string, port: number): boolean {
  const record: DevRecord = { pid: process.pid, port, root };
  try {
    mkdirSync(path.dirname(recordFile(root)), { recursive: true });
    writeFileSync(recordFile(root), `${JSON.stringify(record)}\n`);
    return true;
  } catch {
    return false;
  }
}

/** Records this process as the app's `vp dev` once `server` listens, and removes the record as it closes or the
 * process exits. Writing it never fails the server: a folder it cannot write leaves `vp run dev-stop` nothing to
 * stop, which it says. */
function recordDevServer(server: Pick<Server, "address" | "once"> | null, root: string): void {
  server?.once("listening", () => {
    const address = server.address();
    if (address === null || typeof address === "string" || !writeRecord(root, address.port)) {
      return;
    }
    const remove = (): void => {
      removeRecord(root, process.pid);
    };
    server.once("close", remove);
    process.once("exit", remove);
  });
}

export { readRecord, recordDevServer, recordPath, removeRecord };
export type { DevRecord };
