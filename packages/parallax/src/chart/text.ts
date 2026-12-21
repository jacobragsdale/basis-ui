/* Fitting text to room: wrapping it into lines, and cutting it short, alone or so that several still read apart. */

/** How many times texts cut alike are cut another way before they are left out. */
const mostCuts = 6;

/** Words in lines no wider than `width`, as `measure` measures them; a word wider than that has a line of its own. */
function wrapText(
  text: string,
  width: number,
  measure: (text: string) => number,
): readonly string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const longer = line === "" ? word : `${line} ${word}`;
    if (line !== "" && measure(longer) > width) {
      lines.push(line);
      line = word;
    } else {
      line = longer;
    }
  }
  return line === "" ? lines : [...lines, line];
}

/** `text` cut to fit `width`, ending in an ellipsis where it was cut. */
function fitText(text: string, width: number, measure: (text: string) => number): string {
  if (measure(text) <= width) {
    return text;
  }
  // A longer cut is never narrower, so the longest that fits is found by halves: a few measurements, not one a
  // character dropped.
  let [fits, over] = [0, text.length];
  while (over - fits > 1) {
    const cut = Math.floor((fits + over) / 2);
    if (measure(`${text.slice(0, cut)}…`) > width) {
      over = cut;
    } else {
      fits = cut;
    }
  }
  return fits === 0 ? "" : `${text.slice(0, fits).trimEnd()}…`;
}

/** Where texts that start alike first differ: at the start of the word that differs, and at the character. */
function differAt(texts: readonly string[]): readonly [number, number] {
  const [first = "", ...rest] = texts;
  let shared = 0;
  while (shared < first.length && rest.every((text) => text[shared] === first[shared])) {
    shared += 1;
  }
  return [shared === 0 ? 0 : first.lastIndexOf(" ", shared - 1) + 1, shared];
}

/** The places of different texts that were cut to the same one. */
function cutAlike(texts: readonly string[], cuts: readonly string[]): readonly number[][] {
  const places = Map.groupBy(texts.keys(), (i) => cuts[i] ?? "");
  places.delete("");
  return [...places.values()].filter((alike) => new Set(alike.map((i) => texts[i])).size > 1);
}

/**
 * Each of `texts` cut to its width, no two different ones to the same text: those that `fitText` cuts alike keep the
 * words that tell them apart instead of those they share, as "…staples" and "…discret…", after as many of their first
 * characters as it takes. Any that still read alike are left out, as "".
 */
function fitTexts(
  texts: readonly string[],
  widths: readonly number[],
  measure: (text: string) => number,
): readonly string[] {
  const fit = (text: string, i: number): string => fitText(text, widths[i] ?? 0, measure);
  const cuts = texts.map(fit);
  const starts = texts.map(() => 0);
  const heads = texts.map(() => 0);
  for (let round = 0; round < mostCuts; round += 1) {
    for (const alike of cutAlike(texts, cuts)) {
      const differ = differAt(alike.map((i) => texts[i] ?? ""));
      for (const i of alike) {
        const text = texts[i] ?? "";
        const start = differ.find((at) => at > (starts[i] ?? 0));
        if (start === undefined) {
          heads[i] = (heads[i] ?? 0) + 1;
        }
        starts[i] = start ?? starts[i] ?? 0;
        const rest = text.slice(starts[i]).trimStart();
        // A text the others only add to keeps its start: "Rates" beside "Rates volatility".
        cuts[i] = rest === "" ? fit(text, i) : fit(`${text.slice(0, heads[i])}…${rest}`, i);
      }
    }
  }
  for (const i of cutAlike(texts, cuts).flat()) {
    cuts[i] = "";
  }
  return cuts;
}

export { fitText, fitTexts, wrapText };
