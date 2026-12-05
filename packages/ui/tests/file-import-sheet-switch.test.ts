// @vitest-environment happy-dom
/* While FileImport reads the sheet the user just chose, its Import button waits: the rows shown are about to be
 * replaced, and an import that failed then left the sheet select disabled until another file was chosen. */

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { z } from "zod";

import { FileImport } from "#index.ts";
import { workbookFile } from "#testing/workbook-file.ts";

const gate = vi.hoisted(() => Promise.withResolvers<null>());

vi.mock(import("#components/file-import-read.ts"), async (importOriginal) => {
  const original = await importOriginal();
  const readImport: typeof original.readImport = async (file, options) => {
    const reading = await original.readImport(file, options);
    if (!reading.ok) {
      return reading;
    }
    return {
      ...reading,
      checkOf: async (sheet) => {
        // The chosen sheet's read waits for the test to let it finish.
        await gate.promise;
        return reading.checkOf(sheet);
      },
    };
  };
  return { ...original, readImport };
});

afterEach(cleanup);

const schema = z.object({ cusip: z.string(), par: z.coerce.number() });

const month = [
  ["CUSIP", "Par"],
  ["037833100", 1_000_000],
];

describe("FileImport switching sheets", () => {
  test("waits to import until the chosen sheet is read, and lets the user switch again after a failed import", async () => {
    const refused = new TypeError("Failed to fetch");
    const onImport = vi.fn(async () => Promise.reject(refused));
    render(
      createElement(FileImport, {
        headers: { cusip: "CUSIP", par: "Par" },
        onImport,
        schema,
      }),
    );
    const file = await workbookFile({ November: month, October: month }, { name: "p.xlsx" });
    const input = document.querySelector('input[type="file"]');
    if (!(input instanceof HTMLInputElement)) {
      throw new TypeError("FileImport rendered no file input.");
    }
    fireEvent.change(input, { target: { files: [file] } });
    const select = await screen.findByLabelText<HTMLSelectElement>("Sheet");
    fireEvent.change(select, { target: { value: "October" } });

    const button = screen.getByRole("button", { name: /^Import 1 row/u });
    await waitFor(() => {
      expect(
        button.getAttribute("aria-disabled") ?? button.getAttribute("disabled"),
      ).not.toBeNull();
    });
    fireEvent.click(button);
    expect(onImport).not.toHaveBeenCalled();

    gate.resolve(null);
    await screen.findByText(/sheet October: 1 row/u);
    fireEvent.click(screen.getByRole("button", { name: /^Import 1 row/u }));
    await screen.findByRole("alert");
    expect(onImport).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText<HTMLSelectElement>("Sheet").disabled).toBe(false);
  });
});
