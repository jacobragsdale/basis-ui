import "#styles.css";

import { FileImport } from "@basis/ui";
import type { ReactElement } from "react";
import { describe, expect, test } from "vite-plus/test";
import { render } from "vitest-browser-react";

import { choose, csvFile, goodFile } from "./file-import-test-helpers.ts";
import { positionImportHeaders, positionImportRow } from "./import-schema.ts";
import type { ImportedPosition } from "./import-schema.ts";

/** A positions import, whose imports land in `received`. */
function PositionsImport({
  received,
}: {
  readonly received: (readonly ImportedPosition[])[];
}): ReactElement {
  return (
    <FileImport
      schema={positionImportRow}
      headers={positionImportHeaders}
      onImport={(rows) => {
        received.push(rows);
      }}
    />
  );
}

describe("FileImport's focus", () => {
  test("moves to the summary, a status line, as the preview opens", async () => {
    const screen = await render(<PositionsImport received={[]} />);
    await choose(csvFile(goodFile));
    const summary = screen.getByText("positions.csv: 3 rows, 3 ready to import, 0 with problems.");
    await expect.element(summary).toHaveFocus();
    await expect.element(summary).toHaveRole("status");
  });

  test("Choose another file goes back to the drop zone, with the focus on Choose a file", async () => {
    const received: (readonly ImportedPosition[])[] = [];
    const screen = await render(<PositionsImport received={received} />);
    await choose(csvFile(goodFile));
    await screen.getByRole("button", { name: "Choose another file" }).click();
    await expect.element(screen.getByRole("button", { name: "Choose a file" })).toHaveFocus();
    await expect
      .element(screen.getByRole("table", { name: "Rows in positions.csv" }))
      .not.toBeInTheDocument();
    await expect.element(screen.getByRole("status")).not.toBeInTheDocument();
    expect(received).toStrictEqual([]);
  });

  test("stays on the import button while it waits, then goes to Choose a file", async () => {
    const { promise, resolve } = Promise.withResolvers<null>();
    const screen = await render(
      <FileImport
        schema={positionImportRow}
        headers={positionImportHeaders}
        onImport={async () => {
          await promise;
        }}
      />,
    );
    await choose(csvFile(goodFile));
    await screen.getByRole("button", { name: "Import 3 rows" }).click();
    // Its name gains the spinner's "Importing" while it waits.
    const waiting = screen.getByRole("button", { name: "Importing Import 3 rows" });
    await expect.element(waiting).toHaveAttribute("aria-disabled", "true");
    await expect.element(waiting).toHaveFocus();
    resolve(null);
    await expect
      .element(screen.getByRole("status", { name: "Imported 3 rows from positions.csv." }))
      .toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Choose a file" })).toHaveFocus();
  });

  test("keeps one element round every stage", async () => {
    const screen = await render(<PositionsImport received={[]} />);
    const holder = document.querySelector('[data-slot="file-import"]');
    await choose(csvFile(goodFile));
    await expect.element(screen.getByRole("button", { name: "Import 3 rows" })).toBeVisible();
    expect(document.querySelector('[data-slot="file-import"]')).toBe(holder);
  });
});
