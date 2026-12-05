/* How `vp run shot` reads each `--step`, before any page opens: the step each text is, the line each text it
 * cannot read fails with, and an upload's file, in the app or outside it. shot-steps.test.ts takes the steps on a
 * page. */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, describe, expect, test } from "vite-plus/test";

import { checkStepFiles, stepOf } from "#preset/shot-step-parse.ts";

describe(stepOf, () => {
  test("reads each action, a name or a CSS selector as its target, and the text to type", () => {
    expect(
      [
        "click:Save",
        "hover:#export",
        "type:Amount=1,000",
        "type:[name=amount]=100",
        "type:#note=",
        "press:Control+k",
        "wait:500",
        "wait:css=main table",
        "dblclick:Rates",
        "dblclick:css=[role=grid]@180,52",
        "click:Save@4,4",
        "upload:tests/trades.csv",
        "upload:CSV or Excel file=tests/trades.csv",
        "upload:css=input[type=file]=fixtures/a b.csv",
        "type:css=input[name=amount]=100",
      ].map((source) => stepOf(source)),
    ).toStrictEqual([
      { action: "click", source: "click:Save", target: { name: "Save" } },
      { action: "hover", source: "hover:#export", target: { css: "#export" } },
      { action: "type", source: "type:Amount=1,000", target: { name: "Amount" }, text: "1,000" },
      {
        action: "type",
        source: "type:[name=amount]=100",
        target: { css: "[name=amount]" },
        text: "100",
      },
      { action: "type", source: "type:#note=", target: { css: "#note" }, text: "" },
      { action: "press", key: "Control+k", source: "press:Control+k" },
      { action: "wait", ms: 500, source: "wait:500" },
      { action: "wait", source: "wait:css=main table", target: { css: "main table" } },
      { action: "dblclick", source: "dblclick:Rates", target: { name: "Rates" } },
      {
        action: "dblclick",
        at: { x: 180, y: 52 },
        source: "dblclick:css=[role=grid]@180,52",
        target: { css: "[role=grid]" },
      },
      { action: "click", at: { x: 4, y: 4 }, source: "click:Save@4,4", target: { name: "Save" } },
      { action: "upload", file: "tests/trades.csv", source: "upload:tests/trades.csv" },
      {
        action: "upload",
        file: "tests/trades.csv",
        source: "upload:CSV or Excel file=tests/trades.csv",
        target: { name: "CSV or Excel file" },
      },
      {
        action: "upload",
        file: "fixtures/a b.csv",
        source: "upload:css=input[type=file]=fixtures/a b.csv",
        target: { css: "input[type=file]" },
      },
      {
        action: "type",
        source: "type:css=input[name=amount]=100",
        target: { css: "input[name=amount]" },
        text: "100",
      },
    ]);
  });

  test("splits a target at the = after a bracket that closes none, as the ) of a name", () => {
    expect([stepOf("type:Smile :)=yes"), stepOf("upload:Notes :)=tests/a.csv")]).toStrictEqual([
      { action: "type", source: "type:Smile :)=yes", target: { name: "Smile :)" }, text: "yes" },
      {
        action: "upload",
        file: "tests/a.csv",
        source: "upload:Notes :)=tests/a.csv",
        target: { name: "Notes :)" },
      },
    ]);
  });

  test("refuses each step that cannot be read with its own line", () => {
    const refusals: readonly (readonly [string, string])[] = [
      [
        "Save",
        `ERROR --step "Save" names no action: a step is click:TARGET, dblclick:TARGET, hover:TARGET, type:TARGET=TEXT, upload:FILE, upload:TARGET=FILE, press:KEY, wait:MS or wait:TARGET, such as --step 'click:Save'.`,
      ],
      [
        "jump:Save",
        `ERROR --step "jump:Save" names no action: a step is click:TARGET, dblclick:TARGET, hover:TARGET, type:TARGET=TEXT, upload:FILE, upload:TARGET=FILE, press:KEY, wait:MS or wait:TARGET, such as --step 'click:Save'.`,
      ],
      [
        "click:",
        `ERROR --step "click:" names nothing to click: give a control's name or a CSS selector, such as click:Save or click:#save.`,
      ],
      [
        "hover: ",
        `ERROR --step "hover: " names nothing to hover over: give a control's name or a CSS selector, such as hover:Export or hover:#export.`,
      ],
      [
        "type:Amount",
        `ERROR --step "type:Amount" gives no text to type: write type:TARGET=TEXT, such as type:#amount=100, with nothing after = to clear the field.`,
      ],
      [
        "type:=100",
        `ERROR --step "type:=100" names nothing to type into: write type:TARGET=TEXT, such as type:Amount=100 or type:#amount=100.`,
      ],
      [
        "press:",
        `ERROR --step "press:" names no key: give a key or a chord, such as press:Enter, press:Escape or press:Control+k.`,
      ],
      [
        "dblclick:@10,10",
        `ERROR --step "dblclick:@10,10" names nothing to double-click: give a control's name or a CSS selector, and a point in it for a canvas, such as dblclick:css=[role=grid]@180,52.`,
      ],
      [
        "upload:",
        `ERROR --step "upload:" names no file to upload: give its path from the app's root, such as upload:tests/trades.csv, or the input first, as upload:CSV or Excel file=tests/trades.csv.`,
      ],
      [
        "upload:Import=",
        `ERROR --step "upload:Import=" names no file to upload: give its path from the app's root, such as upload:tests/trades.csv, or the input first, as upload:CSV or Excel file=tests/trades.csv.`,
      ],
      [
        "wait:css=",
        `ERROR --step "wait:css=" says nothing to wait for: give milliseconds or what to wait for, such as wait:500 or wait:Saved.`,
      ],
    ];
    for (const [source, line] of refusals) {
      expect(() => stepOf(source), source).toThrow(expect.objectContaining({ message: line }));
    }
  });
});

describe(checkStepFiles, () => {
  const root = mkdtempSync(path.join(tmpdir(), "basis-ui-shot-step-files-"));
  mkdirSync(path.join(root, "tests"));
  writeFileSync(path.join(root, "..trades.csv"), "cusip\n");
  writeFileSync(path.join(root, "tests/trades.csv"), "cusip\n");

  afterAll(() => {
    rmSync(root, { force: true, recursive: true });
  });

  test("takes a file in the app whose name starts with two dots", () => {
    expect(() => {
      checkStepFiles(root, [stepOf("upload:..trades.csv"), stepOf("upload:tests/trades.csv")]);
    }).not.toThrow();
  });

  test.each(["..", "../trades.csv", "tests/../../trades.csv"])(
    "refuses %s, outside the app",
    (file) => {
      expect(() => {
        checkStepFiles(root, [stepOf(`upload:${file}`)]);
      }).toThrow(
        `ERROR --step "upload:${file}" names ${file}, which is outside the app: copy the file into the app, such as under tests/ or fixtures/, and give its path from the app's root, as upload:tests/trades.csv.`,
      );
    },
  );
});
