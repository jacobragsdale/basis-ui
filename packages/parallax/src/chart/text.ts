/* Fitting text to room: wrapping it into lines, and cutting it short. */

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

export { fitText, wrapText };
