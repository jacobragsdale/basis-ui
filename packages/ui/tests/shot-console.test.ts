/* What `vp run shot` counts as the page's console errors, in the Chromium the preset's Playwright pins: the API's 4xx
 * answers to a query or a mutation, which `BasisApp` reports to telemetry and the page shows, are listed but not
 * counted; every other error is, and the shot's ERROR line quotes the first. */

import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import { chromium } from "playwright";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { z } from "zod";

import { consoleLines, consoleProblems, recordConsole } from "#preset/shot-console.ts";
import type { Logged } from "#preset/shot-console.ts";

/** The page: it asks the API, and reports each failure to the console as `consoleTelemetry` does, with an `ApiError`
 * holding the status, and logs one error of its own. */
const page = `<!doctype html><title>Book</title><script type="module">
class ApiError extends Error { constructor(status) { super("refused"); this.name = "ApiError"; this.status = status; } }
for (const [method, path, source] of [["POST", "/api/trades", "mutation"], ["GET", "/api/bonds/X", "query"], ["GET", "/api/curves", "query"]]) {
  const answer = await fetch(path, { method });
  console.error("[telemetry] error", new ApiError(answer.status), { source });
}
console.error("[telemetry] error", new TypeError("x is undefined"), { source: "render" });
console.error("a problem of the page's own");
</script>`;

const statuses: Readonly<Record<string, number>> = {
  "/api/bonds/X": 404,
  "/api/curves": 500,
  "/api/trades": 422,
};

const browser = await chromium.launch({ headless: true });
let origin = "";
const server = createServer((request, response) => {
  const status = statuses[request.url ?? ""];
  if (status === undefined) {
    response.writeHead(200, { "content-type": "text/html" }).end(page);
    return;
  }
  response.writeHead(status, { "content-type": "application/problem+json" }).end("{}");
});

beforeAll(async () => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = z
    .custom<AddressInfo>((value) => typeof value === "object")
    .parse(server.address());
  origin = `http://127.0.0.1:${String(port)}`;
});

afterAll(async () => {
  await browser.close();
  server.close();
});

/** What the page logged once it has run, read as the shot reads it. */
async function loggedOnPage(): Promise<Logged> {
  const tab = await browser.newPage();
  const logged = recordConsole(tab);
  await tab.goto(`${origin}/book`);
  await tab.waitForFunction(() => document.title === "Book" && document.readyState === "complete");
  await tab.waitForTimeout(500);
  const read = await logged.read();
  await tab.close();
  return read;
}

describe(recordConsole, () => {
  test("lists the API's 4xx answers to a query or a mutation apart, and counts every other error", async () => {
    const read = await loggedOnPage();
    expect(read.answers).toHaveLength(4);
    expect(
      read.answers.filter((line) => line.startsWith("console: [telemetry] error")),
    ).toHaveLength(2);
    expect(read.answers.filter((line) => line.includes("status of 422"))).toHaveLength(1);
    expect(read.answers.filter((line) => line.includes("status of 404"))).toHaveLength(1);
    expect(read.errors).toHaveLength(4);
    expect(read.errors.filter((line) => line.includes("status of 500"))).toHaveLength(1);
    expect(read.errors.at(-1)).toBe("console: a problem of the page's own");
    expect(consoleLines(read).at(-1)).toMatch(
      /^shown, not counted, as the API's 4xx answer the page shows: console: /u,
    );
  });
});

describe(consoleProblems, () => {
  test("quotes the first error, and names the answers not counted", () => {
    expect(
      consoleProblems(
        "/book",
        {
          answers: ["console: [telemetry] error ApiError: refused"],
          errors: [
            "console: Uncaught TypeError: x is undefined\n    at page.js:3",
            "console: another",
          ],
        },
        ".shots/book.console.txt",
      ),
    ).toStrictEqual([
      {
        kind: "console",
        message:
          'ERROR /book logged 2 errors, the first "console, Uncaught TypeError, x is undefined", besides 1 line of the API\'s 4xx answers the page shows, which are not counted, all listed in .shots/book.console.txt: fix them, or read them there before trusting the picture.',
        route: "/book",
      },
    ]);
  });

  test("passes a page whose only errors are the API's answers it shows", () => {
    expect(
      consoleProblems("/book", { answers: ["console: refused"], errors: [] }, "book.console.txt"),
    ).toStrictEqual([]);
  });
});
