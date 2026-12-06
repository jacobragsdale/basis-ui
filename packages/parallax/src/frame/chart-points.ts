/* A scatter's dots, decoded from a chart frame's batch: their positions now, and every value's text, which only a
 * tooltip, a summary or a selection reads, when first asked for. */

import type { ChartFrame } from "#proto/parallax_pb.ts";

import { once, runs } from "./chart-columns.ts";
import type { ChartColumns, LazyTexts } from "./chart-columns.ts";
import type { PointSeries } from "./chart-data.ts";

/** A scatter series' text columns, each read when first asked for. */
interface PointTexts {
  readonly xText: LazyTexts;
  readonly yText: LazyTexts;
  readonly sizeText: LazyTexts;
  readonly fitText: LazyTexts;
  readonly idText: LazyTexts;
  readonly idJson: LazyTexts;
  readonly tooltip: () => readonly (readonly (string | null)[])[];
}

/** The tooltip columns a scatter's dots carry, `tooltip_0` and on, in order. */
function tooltipTexts(columns: ChartColumns): readonly ((from: number, to: number) => LazyTexts)[] {
  const texts: ((from: number, to: number) => LazyTexts)[] = [];
  for (let i = 0; columns.has(`tooltip_${String(i)}`); i += 1) {
    texts.push(columns.lazyTexts(`tooltip_${String(i)}`));
  }
  return texts;
}

/** The text columns of a scatter's dots, each read when first asked for. */
function pointTexts(columns: ChartColumns): (from: number, to: number) => PointTexts {
  const names = ["x_text", "y_text", "size_text", "fit_text", "id_text", "id_json"] as const;
  const [xText, yText, sizeText, fitText, idText, idJson] = names.map((name) =>
    columns.lazyTexts(name),
  );
  const tooltip = tooltipTexts(columns);
  return (from, to) => {
    const of = (texts: ((first: number, end: number) => LazyTexts) | undefined): LazyTexts =>
      texts === undefined ? () => [] : texts(from, to);
    const tips = tooltip.map((texts) => texts(from, to));
    return {
      fitText: of(fitText),
      idJson: of(idJson),
      idText: of(idText),
      sizeText: of(sizeText),
      tooltip: once(() => tips.map((texts) => texts())),
      xText: of(xText),
      yText: of(yText),
    };
  };
}

function decodePoints(frame: ChartFrame, columns: ChartColumns): readonly PointSeries[] {
  const spans = runs(columns.counts32("series"), frame.series.length);
  const [x, y, size] = [columns.floats("x"), columns.floats("y"), columns.floats("size")];
  const textsOf = pointTexts(columns);
  return frame.series.map((series, index): PointSeries => {
    const [from, to] = spans[index] ?? [0, 0];
    const texts = textsOf(from, to);
    return {
      get fitText() {
        return texts.fitText();
      },
      get idJson() {
        return texts.idJson();
      },
      get idText() {
        return texts.idText();
      },
      label: series.label,
      size: size.subarray(from, to),
      get sizeText() {
        return texts.sizeText();
      },
      get tooltip() {
        return texts.tooltip();
      },
      x: x.subarray(from, to),
      get xText() {
        return texts.xText();
      },
      y: y.subarray(from, to),
      get yText() {
        return texts.yText();
      },
    };
  });
}

export { decodePoints };
