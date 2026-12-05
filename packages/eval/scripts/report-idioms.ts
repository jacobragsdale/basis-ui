/* The obsolete React idioms in a round's report: each trial's cell in the outcomes table, and the section that counts
 * each idiom by model. A trial graded before idioms were counted shows a dash until regrade-idioms counts them. */

import { models } from "./common.ts";
import { idiomKeys } from "./idioms.ts";
import type { IdiomKey } from "./idioms.ts";
import { table } from "./markdown.ts";
import type { Result } from "./results.ts";

/** Each idiom's row's name. */
const idiomLabels: Readonly<Record<IdiomKey, string>> = {
  classComponent: "Class component",
  defaultReactImport: "Default React import",
  forwardRef: "`forwardRef`",
  indexKey: "Array index as `key`",
  memo: "`memo`",
  providerElement: "`<X.Provider>`",
  useCallback: "`useCallback`",
  useContext: "`useContext`",
  useEffectElsewhere: "`useEffect` elsewhere in src/",
  useEffectInPages: "`useEffect` in src/pages/",
  useMemo: "`useMemo`",
};

/** A trial's idioms in all but its pages' effects, which are shown beside them: `3 (+2 effects)`. */
function idiomsCell(result: Result): string {
  if (result.idioms === undefined) {
    return "-";
  }
  const effects = result.idioms.useEffectInPages.count;
  const rest = String(result.idioms.total - effects);
  return effects === 0 ? rest : `${rest} (+${String(effects)} effects)`;
}

/** An idiom's count over a model's trials and the number of trials it was in, or a dash when none was counted. */
function idiomCell(trials: readonly Result[], idiom: IdiomKey): string {
  const counts = trials.flatMap((result) =>
    result.idioms === undefined ? [] : [result.idioms[idiom].count],
  );
  if (counts.length === 0) {
    return "-";
  }
  const count = counts.reduce((total, one) => total + one, 0);
  const inTrials = counts.filter((one) => one > 0).length;
  return count === 0
    ? "0"
    : `${String(count)} in ${String(inTrials)} trial${inTrials === 1 ? "" : "s"}`;
}

/** What a reader needs beside the table: the provider tags, the trials not counted, and the files not parsed. */
function idiomNotes(all: readonly Result[]): readonly string[] {
  const tags = [...new Set(all.flatMap((result) => result.idioms?.providerElement.tags ?? []))];
  const uncounted = all.filter((result) => result.idioms === undefined).length;
  const unparsed = all.flatMap((result) =>
    (result.idioms?.unparsed ?? []).map((file) => `${result.task} ${result.model}: ${file}`),
  );
  return [
    tags.length === 0
      ? "No `X.Provider` element was written."
      : `The \`X.Provider\` elements written: ${tags.map((tag) => `\`${tag}\``).join(", ")}. Syntax cannot tell a context's provider from a library's component of that name.`,
    ...(uncounted === 0
      ? []
      : [
          `${String(uncounted)} of ${String(all.length)} trials were graded before idioms were counted, and show a dash: run regrade-idioms.`,
        ]),
    ...(unparsed.length === 0 ? [] : [`Not parsed, so not counted: ${unparsed.join("; ")}.`]),
  ];
}

/** Each idiom by model, as its count over the model's trials and the trials it was in, then the notes. */
function idiomsSection(all: readonly Result[]): string {
  const shown = Object.keys(models).filter((model) => all.some((result) => result.model === model));
  const rows = idiomKeys.map((idiom) => {
    const cells = shown.map((model) =>
      idiomCell(
        all.filter((result) => result.model === model),
        idiom,
      ),
    );
    cells.unshift(idiomLabels[idiom]);
    return cells;
  });
  return [table(["Idiom", ...shown], rows), ...idiomNotes(all)].join("\n\n");
}

export { idiomsCell, idiomsSection };
