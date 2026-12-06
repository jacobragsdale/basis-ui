/* What a chart's view sends the engine leaves out what only the drawing reads, so changing it asks for nothing. */

import { describe, expect, test } from "vite-plus/test";

import { engineLayout } from "#chart/engine-layout.ts";
import { parseLayout } from "#layout/layout.ts";

/** What is sent for a line chart of close by date, with `chart`'s options. */
function sent(chart: Record<string, unknown>): string {
  return JSON.stringify(
    engineLayout(parseLayout({ chart: { kind: "line", x: "date", y: ["close"], ...chart } })),
  );
}

describe(engineLayout, () => {
  test("is the same whatever only the drawing reads, and changes with what the engine computes from", () => {
    const plain = sent({});
    for (const drawn of [
      { reverse_y: true },
      { reverse_y_right: true },
      { rising: "loss" },
      { donut: false },
      { labels: false },
      { drawing_tools: false },
      { hidden: ["close"], log_y: true },
    ]) {
      expect(sent(drawn), JSON.stringify(drawn)).toBe(plain);
    }
    expect(sent({ y: ["open"] })).not.toBe(plain);
  });
});
