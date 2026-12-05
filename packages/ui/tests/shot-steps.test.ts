/* `vp run shot`'s steps taken, in the Chromium the preset's Playwright pins, on a small page, and each line a step that
 * cannot be taken fails with; shot-step-parse.test.ts reads them. */

import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { RequestListener, Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

import { chromium } from "playwright";
import type { Page } from "playwright";
import { afterAll, describe, expect, test } from "vite-plus/test";
import { z } from "zod";

import { checkStepFiles, stepOf } from "#preset/shot-step-parse.ts";
import { takeSteps } from "#preset/shot-steps.ts";
import type { StepContext } from "#preset/shot-steps.ts";

/** A form to act on: a field by its label, one by its placeholder, a button that shows a message, two buttons of one
 * name, a hidden button, a disabled one, a cell that keeps where it was double-clicked, and a hidden file input, named
 * by its label, with the button that opens its chooser. */
const formPage = `<!doctype html><title>Form</title>
<label for="amount">Amount</label><input id="amount">
<input placeholder="Note" id="note">
<button id="save" onclick="document.querySelector('#saved').hidden = false">Save</button>
<p id="saved" hidden>Saved</p>
<button>Twice</button><button>Twice</button>
<button hidden>Hidden</button>
<button disabled>Locked</button>
<p id="cell" ondblclick="this.dataset.at = event.offsetX + ',' + event.offsetY" style="width:200px;height:40px">Rates</p>
<label for="file">CSV or Excel file</label><input id="file" type="file" style="display:none" onchange="document.querySelector('#chosen').textContent = this.files[0].name">
<button id="choose" onclick="document.querySelector('#file').click()">Choose a file</button>
<p id="chosen"></p>
<script>document.addEventListener("keydown", (event) => { if (event.key === "Enter") document.title = "Entered"; });</script>`;

/** The server the pages come from, on a free port, and its origin. */
async function serve(
  handler: RequestListener,
): Promise<{ readonly server: Server; readonly origin: string }> {
  const created = createServer(handler);
  created.listen(0, "127.0.0.1");
  await once(created, "listening");
  const { port } = z
    .custom<AddressInfo>((value) => typeof value === "object")
    .parse(created.address());
  return { origin: `http://127.0.0.1:${String(port)}`, server: created };
}

const { server, origin } = await serve((_request, response) => {
  response.setHeader("content-type", "text/html");
  response.end(formPage);
});
const browser = await chromium.launch({ headless: true });

/** The app's root the uploads are found from, holding `tests/trades.csv`. */
const root = mkdtempSync(path.join(tmpdir(), "basis-ui-shot-steps-"));
mkdirSync(path.join(root, "tests"));
writeFileSync(path.join(root, "tests/trades.csv"), "CUSIP,Par\n91282CJL6,5000000\n");

afterAll(async () => {
  await browser.close();
  server.close();
  rmSync(root, { force: true, recursive: true });
});

/** A fresh page of the form, and the context its steps run in. */
async function form(): Promise<{ readonly page: Page; readonly context: StepContext }> {
  const page = await browser.newPage();
  await page.goto(`${origin}/`);
  const context: StepContext = {
    files: ".shots/form",
    page,
    root,
    route: "/form",
    settle: async () => {
      await page.waitForTimeout(0);
    },
  };
  return { context, page };
}

/** The line taking `sources` on the form fails with. */
async function failure(sources: readonly string[]): Promise<string> {
  const { page, context } = await form();
  try {
    await takeSteps(
      context,
      sources.map((source) => stepOf(source)),
    );
    return "";
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  } finally {
    await page.close();
  }
}

/** What the form page shows after `sources`: the file chosen, and the point the cell was double-clicked at. */
async function chosen(sources: readonly string[]): Promise<string> {
  const { page, context } = await form();
  await takeSteps(
    context,
    sources.map((source) => stepOf(source)),
  );
  const text = (await page.textContent("#chosen")) ?? "";
  const at = (await page.getAttribute("#cell", "data-at")) ?? "";
  await page.close();
  return `${text} ${at}`.trim();
}

describe(takeSteps, () => {
  test("types by label, placeholder and selector, clicks, presses and waits for what shows", async () => {
    const { page, context } = await form();
    await takeSteps(
      context,
      [
        "type:Amount=1,000",
        "type:Note=for the desk",
        "type:#amount=2,000",
        "click:Save",
        "wait:Saved",
        "press:Enter",
        "wait:10",
      ].map((source) => stepOf(source)),
    );
    expect(await page.inputValue("#amount")).toBe("2,000");
    expect(await page.inputValue("#note")).toBe("for the desk");
    expect(await page.isVisible("#saved")).toBe(true);
    expect(await page.title()).toBe("Entered");
    await page.close();
  });

  test("double-clicks at a point, and uploads a file of the app to a hidden input by its label, the page's one input, or the chooser a button opens", async () => {
    expect(await chosen(["dblclick:Rates@30,12"])).toBe("30,12");
    expect(await chosen(["dblclick:#cell"])).toBe("100,20");
    expect(await chosen(["upload:CSV or Excel file=tests/trades.csv"])).toBe("trades.csv");
    expect(await chosen(["upload:tests/trades.csv"])).toBe("trades.csv");
    expect(await chosen(["upload:Choose a file=tests/trades.csv"])).toBe("trades.csv");
  });

  test("fails, before any page opens, on an upload of a file the app does not hold", () => {
    expect(() => {
      checkStepFiles(root, [stepOf("upload:tests/missing.csv")]);
    }).toThrow(
      `ERROR --step "upload:tests/missing.csv" names tests/missing.csv, which is not a file in the app: write the file first, or give the path of one from the app's root, such as upload:tests/trades.csv or upload:fixtures/trades.csv.`,
    );
    expect(() => {
      checkStepFiles(root, [stepOf("upload:../outside.csv")]);
    }).toThrow(
      `ERROR --step "upload:../outside.csv" names ../outside.csv, which is outside the app: copy the file into the app, such as under tests/ or fixtures/, and give its path from the app's root, as upload:tests/trades.csv.`,
    );
    expect(() => {
      checkStepFiles(root, [stepOf("upload:tests/trades.csv")]);
    }).not.toThrow();
  });

  test("fails with its own line when a step cannot be taken", { timeout: 60_000 }, async () => {
    expect(await failure(["type:Amount=1", "click:Nowhere"])).toBe(
      `ERROR step 2, click:Nowhere, found nothing named "Nowhere" on /form within 5 s: pick a name from .shots/form.aria.yml, written as the page stood, or give a CSS selector, as css=main button.`,
    );
    expect(await failure(["click:Twice"])).toBe(
      `ERROR step 1, click:Twice, found 2 elements named "Twice" on /form: give a name only one of them has, or a CSS selector that picks one, as css=main button.`,
    );
    expect(await failure(["hover:Hidden"])).toBe(
      `ERROR step 1, hover:Hidden, found nothing named "Hidden" on /form within 5 s: pick a name from .shots/form.aria.yml, written as the page stood, or give a CSS selector, as css=main button.`,
    );
    expect(await failure(["press:Entr"])).toBe(
      "ERROR step 1, press:Entr, names no key Playwright knows: give one such as Enter, Escape, Tab, ArrowDown or Control+k.",
    );
    expect(await failure(["type:Save=1"])).toBe(
      "ERROR step 1, type:Save=1, found an element that takes no text: name the field by its label or placeholder, or give its CSS selector, as type:#amount=100.",
    );
    expect(await failure(["click:Locked"])).toBe(
      "ERROR step 1, click:Locked, could not click on /form within 5 s, as the element stayed hidden, disabled or covered: add the step that makes it ready before it, then look at .shots/form.png, written as the page stood.",
    );
    expect(await failure(["upload:Save=tests/trades.csv"])).toBe(
      "ERROR step 1, upload:Save=tests/trades.csv, found what it names on /form, but no file chooser opened within 5 s: name the file input itself, by its label, as upload:CSV or Excel file=tests/trades.csv, or give its CSS selector, as upload:css=input[type=file]=tests/trades.csv.",
    );
    expect(await failure(["click:css=main >>> ["])).toMatch(
      /^ERROR step 1, click:css=main >>> \[, failed on \/form \(.+\): look at \.shots\/form\.png and \.shots\/form\.aria\.yml, written as the page stood, and fix the step\.$/u,
    );
  });
});
