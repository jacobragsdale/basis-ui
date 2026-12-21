import { describe, expect, test } from "vite-plus/test";

import { fitText, fitTexts, wrapText } from "#chart/text.ts";

/** Characters of different widths, as a proportional face's are. */
function varied(text: string): number {
  let width = 0;
  for (let i = 0; i < text.length; i += 1) {
    width += 3 + ((text.codePointAt(i) ?? 0) % 7);
  }
  return width;
}

/** `text` cut as fitText cut it before, a character at a time. */
function linear(text: string, width: number): string {
  if (varied(text) <= width) {
    return text;
  }
  let cut = text.length;
  while (cut > 0 && varied(`${text.slice(0, cut)}…`) > width) {
    cut -= 1;
  }
  return cut === 0 ? "" : `${text.slice(0, cut).trimEnd()}…`;
}

// Every character 6 px wide.
function measure(text: string): number {
  return text.length * 6;
}

describe("fitting text to room", () => {
  test("wraps words into lines that fit, keeping a long word whole on its own line", () => {
    expect(wrapText("A pie can't show negative values", 60, measure)).toStrictEqual([
      "A pie",
      "can't show",
      "negative",
      "values",
    ]);
    expect(wrapText("Unbreakable", 30, measure)).toStrictEqual(["Unbreakable"]);
  });

  test("cuts text at its end with an ellipsis, and leaves text that fits", () => {
    expect(fitText("Emerging Markets", 60, measure)).toBe("Emerging…");
    expect(fitText("Rates", 60, measure)).toBe("Rates");
    expect(fitText("Rates", 3, measure)).toBe("");
  });

  test("cuts where cutting a character at a time would, measuring a few times rather than once a character", () => {
    const texts = [
      "Emerging Markets Investment Grade",
      "US Treasuries 10Y",
      "A",
      "Rates  and   spreads",
      "",
    ];
    for (const text of texts) {
      for (let width = 0; width <= 240; width += 1) {
        expect(fitText(text, width, varied)).toBe(linear(text, width));
      }
    }
    let measured = 0;
    const counted = (text: string): number => {
      measured += 1;
      return measure(text);
    };
    fitText("x".repeat(200), 60, counted);
    expect(measured).toBeLessThanOrEqual(10);
  });
});

/** `texts` cut to `width` each. */
function cutAll(texts: readonly string[], width: number): readonly string[] {
  return fitTexts(
    texts,
    texts.map(() => width),
    measure,
  );
}

describe("cutting several texts to room", () => {
  test("keeps the words that tell texts apart, rather than the start they share", () => {
    expect(cutAll(["Consumer staples", "Consumer discretionary", "Energy"], 54)).toStrictEqual([
      "…staples",
      "…discret…",
      "Energy",
    ]);
    expect(cutAll(["Consumer staples", "Consumer discretionary"], 30)).toStrictEqual([
      "…sta…",
      "…dis…",
    ]);
    expect(cutAll(["UST 91282CJZ5", "UST 91282CKA8"], 36)).toStrictEqual(["…JZ5", "…KA8"]);
    expect(cutAll(["Rates", "Rates volatility"], 24)).toStrictEqual(["Rat…", "…vo…"]);
  });

  test("keeps first letters too where the words left are the same", () => {
    expect(
      cutAll(["Corporate bonds", "Corporate loans", "Municipal bonds", "Municipal loans"], 48),
    ).toStrictEqual(["C…bonds", "C…loans", "M…bonds", "M…loans"]);
  });

  test("gives no two different texts the same cut at any width, and equal texts one cut", () => {
    const texts = [
      "Consumer staples",
      "Consumer services A",
      "Consumer services B",
      "Corporate bonds 2030",
      "Corporate bonds 2031",
      "Municipal bonds 2030",
      "Energy",
      "Energy",
    ];
    for (let width = 0; width <= 130; width += 1) {
      const cuts = cutAll(texts, width);
      const shown = [...new Set(texts)].map((text) => cuts[texts.indexOf(text)]);
      const left = shown.filter((text) => text !== "");
      expect(new Set(left).size).toBe(left.length);
      expect(cuts.at(-1)).toBe(cuts.at(-2));
      expect(cuts.every((text) => measure(text) <= width)).toBe(true);
    }
    expect(cutAll(texts, 130)).toStrictEqual(texts);
  });
});
