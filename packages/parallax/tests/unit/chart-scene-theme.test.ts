/* A chart's model is made with the theme's sizes: its series' line width and its line of small text, rather than the
 * model's own defaults. */

import { describe, expect, test, vi } from "vite-plus/test";

import { SceneModel } from "#chart/scene-model.ts";
import { parseLayout } from "#layout/layout.ts";
import { defaultTheme } from "#theme/read.ts";

import { frameOf, pointsOf } from "./chart-pointer-inputs.ts";

const characterWidth = 6;

describe("a chart's model", () => {
  test("draws its series in the theme's line width", () => {
    const scene = new SceneModel({
      changed: vi.fn<() => void>(),
      measure: (text): number => text.length * characterWidth,
    });
    scene.setLayout(parseLayout({ chart: { kind: "line", x: "date", y: ["close"] } }), undefined);
    scene.frame = frameOf({
      kind: "series",
      series: [
        pointsOf("close", [
          [0, 1],
          [1, 2],
        ]),
      ],
    });
    scene.size = { height: 300, width: 400 };
    scene.theme = { ...defaultTheme("light"), lineHeightSmall: "20px", lineWidth: "3px" };
    const widths = (scene.model(null)?.marks ?? []).flatMap((mark) =>
      mark.kind === "line" ? [mark.width] : [],
    );
    expect(widths).toStrictEqual([3]);
  });
});
