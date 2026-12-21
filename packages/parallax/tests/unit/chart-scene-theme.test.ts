/* A chart's model is made with the theme's line of small text, which its labels need room for. */

import { describe, expect, test, vi } from "vite-plus/test";

import { SceneModel } from "#chart/scene-model.ts";
import { parseLayout } from "#layout/layout.ts";

import { theme } from "../theme-inputs.ts";

import { frameOf, pointsOf } from "./chart-pointer-inputs.ts";

const characterWidth = 6;

describe("a chart's model", () => {
  test("gives its top label half of the theme's line above the plot", () => {
    const scene = new SceneModel({
      changed: vi.fn<() => void>(),
      measure: (text): number => text.length * characterWidth,
    });
    scene.setLayout(parseLayout({ chart: { kind: "line", x: "date", y: ["close"] } }));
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
    scene.theme = { ...theme, lineHeightSmall: 40 };
    expect(scene.model(null)?.plot.y).toBe(20);
  });
});
