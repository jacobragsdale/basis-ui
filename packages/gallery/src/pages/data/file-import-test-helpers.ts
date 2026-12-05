/* What FileImport's tests share: a good file of positions, as a CSV file, chosen through the import's input. */

import { page, userEvent } from "vite-plus/test/browser";

const goodFile = [
  "CUSIP,Book,Par amount,Price,Note",
  "91282CRF0,Rates,5000M,99.515625,",
  "91282CRT0,Agency,250M,100.5,Hedge",
  "91282CRU7,Credit,1.5mm,100,",
].join("\r\n");

function csvFile(text: string, name = "positions.csv"): File {
  return new File([text], name, { type: "text/csv" });
}

/** Chooses `file` through the drop zone's file input. */
async function choose(file: File): Promise<void> {
  await userEvent.upload(page.getByLabelText("CSV or Excel file"), file);
}

export { choose, csvFile, goodFile };
