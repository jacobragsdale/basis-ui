// @vitest-environment happy-dom
/* A pivot's settings are named by its label, so two pivots on one page have settings a screen reader, and a test, tell
 * apart; a pivot without a label keeps "Pivot settings". */

import { act, createElement } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, test } from "vite-plus/test";

import { Pivot } from "#pivot/pivot.tsx";
import { ParallaxProvider } from "#react/provider.tsx";
import { useDataset } from "#react/use-dataset.ts";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);

/** A pivot of positions by fund. */
const layout = { group_by: ["fund"], measures: [{ aggregate: "count_all" as const }] };

/** Two labelled pivots of one dataset, and one without a label. */
function Pivots(): ReactNode {
  const positions = useDataset("positions", () => new ArrayBuffer(8));
  return createElement(
    "main",
    null,
    createElement(Pivot, { dataset: positions, label: "Exposure", layout }),
    createElement(Pivot, { dataset: positions, label: "Risk", layout }),
    createElement(Pivot, { dataset: positions, layout }),
  );
}

test("names each pivot's settings by its label, and one without a label's as Pivot settings", async () => {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(createElement(ParallaxProvider, null, createElement(Pivots)));
    await Promise.resolve();
  });
  const names = [...container.querySelectorAll("aside")].map((aside) =>
    aside.getAttribute("aria-label"),
  );
  expect(names).toStrictEqual(["Exposure settings", "Risk settings", "Pivot settings"]);
  await act(async () => {
    root.unmount();
    await Promise.resolve();
  });
});
