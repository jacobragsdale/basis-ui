/* `vp run dev-stop`: `vp dev` records its process and port once it listens, and the task stops exactly that process,
 * once it answers as the app's own, and removes the record; with nothing running, or a record that is no longer true,
 * it fails with an ERROR line and stops nothing. The dev server is a fake: Node answering at a port as the app's
 * `vp dev` would, recorded by the preset's own `recordDevServer`. */

import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import { readRecord, recordPath } from "#preset/dev-record.ts";
import { devStop } from "#preset/dev-stop.ts";
import { rootPath } from "#preset/fixture-mode.ts";

vi.setConfig({ testTimeout: 30_000 });

const packageRoot = fileURLToPath(new URL("..", import.meta.url));
const recordModule = pathToFileURL(path.join(packageRoot, "src/preset/dev-record.ts")).href;

/** The fake `vp dev`: answers at a free port with the root it is given at `rootPath`, as the app's does, and records
 * itself as the preset's plugin does. */
const fakeDev = `
import { createServer } from "node:http";
const { recordDevServer } = await import(process.argv[1]);
const server = createServer((request, response) => {
  response.end(request.url === ${JSON.stringify(rootPath)} ? process.env.ANSWER_ROOT : "<!doctype html>");
});
recordDevServer(server, process.env.APP_ROOT);
server.listen(0, "127.0.0.1");
process.on("SIGTERM", () => server.close(() => process.exit(0)));
`;

const roots: string[] = [];
const children: ChildProcess[] = [];

afterEach(() => {
  for (const child of children.splice(0)) {
    child.kill("SIGKILL");
  }
  for (const root of roots.splice(0)) {
    rmSync(root, { force: true, recursive: true });
  }
});

function appRoot(): string {
  const root = mkdtempSync(path.join(tmpdir(), "basis-ui-dev-stop-"));
  roots.push(root);
  return root;
}

/** Waits until `check` holds, at most 10 s. */
async function until(check: () => boolean, waited = 0): Promise<void> {
  if (check() || waited > 10_000) {
    return;
  }
  await sleep(50);
  await until(check, waited + 50);
}

/** The fake `vp dev` of the app at `root`, once it has recorded itself; it answers as the app at `answers`. */
async function fakeDevOf(root: string, answers = root): Promise<ChildProcess> {
  const child = spawn(process.execPath, ["--input-type=module", "-e", fakeDev, recordModule], {
    env: { ...process.env, ANSWER_ROOT: answers, APP_ROOT: root },
    stdio: "ignore",
  });
  children.push(child);
  await until(() => readRecord(root) !== undefined);
  return child;
}

const startAgain =
  "start one with vp dev only to drive the app with Playwright, since vp run shot starts and stops its own.";

describe(devStop, () => {
  test("stops the vp dev the app recorded, by its process, and removes the record", async () => {
    const root = appRoot();
    const child = await fakeDevOf(root);
    const record = readRecord(root);
    expect(record).toMatchObject({ pid: child.pid, root });
    const exited = once(child, "exit");
    expect(await devStop(root, [])).toBe(
      `Stopped vp dev, process ${String(child.pid)}, which served http://localhost:${String(record?.port)}/.`,
    );
    await exited;
    expect(existsSync(path.join(root, recordPath))).toBe(false);
  });

  test("fails with the fix when no vp dev is recorded", async () => {
    await expect(devStop(appRoot(), [])).rejects.toThrow(
      `ERROR no vp dev of this app is running, since none is recorded in ${recordPath}, so nothing was stopped: ${startAgain}`,
    );
  });

  test("fails when the vp dev recorded has ended, and removes its record", async () => {
    const root = appRoot();
    const child = await fakeDevOf(root);
    const port = readRecord(root)?.port ?? 0;
    // Killed outright, so it leaves its record behind, as a crash would.
    child.kill("SIGKILL");
    await once(child, "exit");
    await expect(devStop(root, [])).rejects.toThrow(
      `ERROR no vp dev of this app is running: the one recorded, process ${String(child.pid)} at http://localhost:${String(port)}, has ended, and its record is removed: ${startAgain}`,
    );
    expect(existsSync(path.join(root, recordPath))).toBe(false);
  });

  test("stops nothing when the process recorded does not answer as this app's vp dev", async () => {
    const root = appRoot();
    const child = await fakeDevOf(root, "/another/app");
    const port = readRecord(root)?.port ?? 0;
    await expect(devStop(root, [])).rejects.toThrow(
      `ERROR process ${String(child.pid)}, which ${recordPath} records, does not answer at http://localhost:${String(port)} as this app's vp dev, so it may be another program and was not stopped; its record is removed: stop that vp dev with Ctrl+C in the terminal that started it.`,
    );
    expect(child.exitCode).toBeNull();
    expect(child.signalCode).toBeNull();
  });

  test("a record it cannot read is no record", async () => {
    const root = appRoot();
    mkdirSync(path.dirname(path.join(root, recordPath)), { recursive: true });
    writeFileSync(path.join(root, recordPath), "{");
    await expect(devStop(root, [])).rejects.toThrow(/^ERROR no vp dev of this app is running, /u);
  });
});
